"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureSupabaseStorageRole = exports.setAdminClaim = exports.onWorkCompletionReportCreated = exports.onBookingUpdated = exports.onReviewCreated = exports.sendDailyEngagementNotifications = exports.sendTestBroadcast = exports.onNotificationCreated = exports.onJobCreated = void 0;
const firestore_1 = require("firebase-functions/v2/firestore");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");
admin.initializeApp();
const db = admin.firestore();
function distanceKm(lat1, lng1, lat2, lng2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
/**
 * Trusted Job Matching Trigger:
 * Matches approved professionals within configured radius (3-5 km) and sends notifications + FCM push.
 */
exports.onJobCreated = (0, firestore_1.onDocumentCreated)('jobs/{jobId}', async (event) => {
    const job = event.data?.data();
    if (!job)
        return;
    const settingsSnap = await db.doc('platformSettings/marketplace').get();
    const maxRadius = Math.min(5, settingsSnap.data()?.maxMatchingRadiusKm || 5);
    const radius = Math.min(maxRadius, job.matchingRadiusKm || 3);
    const prosSnap = await db
        .collection('professionals')
        .where('status', '==', 'approved')
        .where('categoryId', '==', job.categoryId)
        .where('available', '==', true)
        .limit(50)
        .get();
    const matchedIds = [];
    const batch = db.batch();
    for (const docSnap of prosSnap.docs) {
        const pro = docSnap.data();
        const dist = distanceKm(job.lat, job.lng, pro.lat, pro.lng);
        if (dist <= radius) {
            matchedIds.push(pro.userId);
            const notifRef = db.collection('notifications').doc();
            batch.set(notifRef, {
                userId: pro.userId,
                type: 'new_matching_job',
                title: `New ${job.categoryName} Job Nearby`,
                body: `"${job.title}" in ${job.approximateLocation} (${dist.toFixed(1)} km away).`,
                link: '/professional/jobs',
                read: false,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
        }
    }
    if (matchedIds.length > 0) {
        batch.update(event.data.ref, { matchedProfessionalIds: matchedIds });
        await batch.commit();
    }
});
/** Sends a web push whenever an in-app notification is created. */
exports.onNotificationCreated = (0, firestore_1.onDocumentCreated)('notifications/{notificationId}', async (event) => {
    const notification = event.data?.data();
    if (!notification?.userId)
        return;
    const userSnap = await db.doc(`users/${notification.userId}`).get();
    const tokens = userSnap.data()?.fcmTokens;
    if (!Array.isArray(tokens) || tokens.length === 0)
        return;
    await admin.messaging().sendEachForMulticast({
        tokens: tokens.filter((token) => typeof token === 'string' && token.length > 0),
        notification: {
            title: notification.title || 'Kaarshud update',
            body: notification.body || 'You have a new marketplace update.',
        },
        data: {
            link: notification.link || '/',
            notificationId: event.params.notificationId,
        },
    });
});
/** Admin-only broadcast used for verifying browser push delivery. */
exports.sendTestBroadcast = (0, https_1.onCall)(async (request) => {
    if (request.auth?.token.email !== 'grandszaheer01@gmail.com') {
        throw new https_1.HttpsError('permission-denied', 'Admin access required.');
    }
    const title = typeof request.data?.title === 'string' ? request.data.title.slice(0, 140) : 'Test notification';
    const body = typeof request.data?.body === 'string' ? request.data.body.slice(0, 500) : 'Browser push is working.';
    const users = await db.collection('users').limit(500).get();
    const batch = db.batch();
    const tokens = [];
    users.docs.forEach((user) => {
        const data = user.data();
        batch.set(db.collection('notifications').doc(), { userId: user.id, type: 'admin_test', title, body, link: '/', read: false, createdAt: admin.firestore.FieldValue.serverTimestamp() });
        if (Array.isArray(data.fcmTokens))
            tokens.push(...data.fcmTokens.filter((token) => typeof token === 'string'));
    });
    await batch.commit();
    if (tokens.length)
        await admin.messaging().sendEachForMulticast({ tokens, notification: { title, body }, data: { link: '/' } });
    return { users: users.size, tokens: tokens.length };
});
/** Sends one useful, non-spammy engagement reminder per user each day. */
exports.sendDailyEngagementNotifications = (0, scheduler_1.onSchedule)('0 10 * * *', async () => {
    const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
    const users = await db.collection('users').where('accountStatus', '==', 'active').limit(500).get();
    await Promise.all(users.docs.map(async (userDoc) => {
        const user = userDoc.data();
        const ref = db.collection('notifications').doc(`${userDoc.id}_daily_${dateKey}`);
        const title = user.role === 'professional' ? 'New opportunities are waiting' : 'Find the right help today';
        const body = user.role === 'professional'
            ? 'Check nearby jobs and respond early to get more opportunities.'
            : 'Explore trusted professionals or post a job in a few quick steps.';
        await ref.set({ userId: userDoc.id, type: 'daily_engagement', title, body, link: user.role === 'professional' ? '/professional/jobs' : '/explore', read: false, createdAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
        const tokens = Array.isArray(user.fcmTokens) ? user.fcmTokens.filter((token) => typeof token === 'string') : [];
        if (tokens.length) {
            await admin.messaging().sendEachForMulticast({ tokens, notification: { title, body }, data: { link: user.role === 'professional' ? '/professional/jobs' : '/explore' } });
        }
    }));
});
/**
 * Trusted Review Aggregation Trigger:
 * Recalculates averageRating and reviewCount when a verified review is created.
 */
exports.onReviewCreated = (0, firestore_1.onDocumentCreated)('reviews/{reviewId}', async (event) => {
    const review = event.data?.data();
    if (!review || review.status !== 'approved')
        return;
    const reviewsSnap = await db
        .collection('reviews')
        .where('professionalId', '==', review.professionalId)
        .where('status', '==', 'approved')
        .get();
    const count = reviewsSnap.size;
    const total = reviewsSnap.docs.reduce((sum, d) => sum + (Number(d.data().rating) || 0), 0);
    const avg = count > 0 ? Math.round((total / count) * 10) / 10 : 0;
    await db.doc(`professionals/${review.professionalId}`).update({
        averageRating: avg,
        reviewCount: count,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
});
/**
 * Trusted Booking Completion Trigger:
 * Increments completedJobs and satisfiedClients counters securely on the backend.
 */
exports.onBookingUpdated = (0, firestore_1.onDocumentUpdated)('bookings/{bookingId}', async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after)
        return;
    if (before.status !== 'completed' && after.status === 'completed') {
        await db.doc(`professionals/${after.professionalId}`).update({
            completedJobs: admin.firestore.FieldValue.increment(1),
            satisfiedClients: admin.firestore.FieldValue.increment(1),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
    }
});
/**
 * Chat/hire completion path. These jobs do not create a booking, so they must
 * update the same worker counters when the customer submits a completion report.
 */
exports.onWorkCompletionReportCreated = (0, firestore_1.onDocumentCreated)('workCompletionReports/{reportId}', async (event) => {
    const report = event.data?.data();
    if (!report || report.status !== 'reported_completed' || !report.professionalId)
        return;
    const markerRef = db.doc(`completionCounterUpdates/${event.params.reportId}`);
    await db.runTransaction(async (transaction) => {
        const marker = await transaction.get(markerRef);
        if (marker.exists)
            return;
        transaction.set(markerRef, {
            reportId: event.params.reportId,
            professionalId: report.professionalId,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        transaction.update(db.doc(`professionals/${report.professionalId}`), {
            completedJobs: admin.firestore.FieldValue.increment(1),
            satisfiedClients: admin.firestore.FieldValue.increment(1),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
    });
});
/**
 * Admin-Only Custom Claim & Promotion Validation Callable
 */
exports.setAdminClaim = (0, https_1.onCall)(async (request) => {
    if (!request.auth?.token.email_verified) {
        throw new https_1.HttpsError('unauthenticated', 'Verified authentication required.');
    }
    const callerEmail = request.auth.token.email;
    const callerAdminDoc = await db.doc(`admins/${request.auth.uid}`).get();
    if (callerEmail !== 'grandszaheer01@gmail.com' && !callerAdminDoc.exists) {
        throw new https_1.HttpsError('permission-denied', 'Administrator privileges required.');
    }
    const targetUid = String(request.data?.targetUid || '');
    if (!targetUid) {
        throw new https_1.HttpsError('invalid-argument', 'targetUid is required.');
    }
    const targetUser = await admin.auth().getUser(targetUid);
    await admin.auth().setCustomUserClaims(targetUid, {
        ...(targetUser.customClaims || {}),
        admin: true,
    });
    await db.doc(`admins/${targetUid}`).set({
        grantedBy: request.auth.uid,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return { ok: true };
});
/** Ensures Firebase ID tokens carry the role Supabase expects for RLS. */
exports.ensureSupabaseStorageRole = (0, https_1.onCall)(async (request) => {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError('unauthenticated', 'Sign in before accessing file storage.');
    }
    const user = await admin.auth().getUser(request.auth.uid);
    const claims = user.customClaims || {};
    if (claims.role !== 'authenticated') {
        await admin.auth().setCustomUserClaims(user.uid, {
            ...claims,
            role: 'authenticated',
        });
    }
    return { ok: true };
});
//# sourceMappingURL=index.js.map