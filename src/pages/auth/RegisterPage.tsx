
import React, { useState } from 'react';
import { reload } from 'firebase/auth';
import { Link } from 'react-router-dom';
import {
  Mail,
  Lock,
  User as UserIcon,
  Phone,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Briefcase,
} from 'lucide-react';

import { useAuth } from '../../context/AuthContext';
import {
  registerWithEmail,
  signInWithGoogleAccount,
  ensureUserProfile,
  getUserProfile,
  logoutUser,
} from '../../services/auth/authService';
import { isValidEmail, isValidFrenchPhoneNumber } from '../../utils/validation';
import { usePostAuthRedirect } from '../../hooks/usePostAuthRedirect';
import { useLocale } from '../../context/LocaleContext';
import { CustomSelect } from '../../components/common/CustomSelect';

type SignupRole = 'customer' | 'professional';

export function RegisterPage() {
  const { t } = useLocale();
  const { setPendingSignupRole, refreshProfile, firebaseUser, userProfile, loadingProfile } = useAuth();

  const [selectedRole, setSelectedRole] = useState<SignupRole>('customer');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+33');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [checkingSignup, setCheckingSignup] = useState(false);
  const [verificationPending, setVerificationPending] = useState(false);

  const phoneCountryOptions = [
    { value: '+1', label: "United States and Canada (+ 001)" },
    { value: '+93', label: "Afghanistan (+ 093)" },
    { value: '+355', label: "Albania (+ 355)" },
    { value: '+213', label: "Algeria (+ 213)" },
    { value: '+684', label: "American Samoa (+ 684)" },
    { value: '+376', label: "Andorra (+ 376)" },
    { value: '+244', label: "Angola (+ 244)" },
    { value: '+1', label: "Anguilla (+ 001)" },
    { value: '+672', label: "Antarctica (+ 672)" },
    { value: '+1', label: "Antigua and Barbuda (+ 001)" },
    { value: '+54', label: "Argentina (+ 054)" },
    { value: '+374', label: "Armenia (+ 374)" },
    { value: '+297', label: "Aruba (+ 297)" },
    { value: '+61', label: "Australia (+ 061)" },
    { value: '+43', label: "Austria (+ 043)" },
    { value: '+994', label: "Azerbaijan (+ 994)" },
    { value: '+1', label: "Bahamas (+ 001)" },
    { value: '+973', label: "Bahrain (+ 973)" },
    { value: '+880', label: "Bangladesh (+ 880)" },
    { value: '+1', label: "Barbados (+ 001)" },
    { value: '+375', label: "Belarus (+ 375)" },
    { value: '+32', label: "Belgium (+ 032)" },
    { value: '+501', label: "Belize (+ 501)" },
    { value: '+229', label: "Benin (+ 229)" },
    { value: '+1', label: "Bermuda (+ 001)" },
    { value: '+975', label: "Bhutan (+ 975)" },
    { value: '+591', label: "Bolivia (+ 591)" },
    { value: '+387', label: "Bosnia and Herzegovina (+ 387)" },
    { value: '+267', label: "Botswana (+ 267)" },
    { value: '+55', label: "Brazil (+ 055)" },
    { value: '+246', label: "British Indian Ocean Territory (+ 246)" },
    { value: '+673', label: "Brunei (+ 673)" },
    { value: '+359', label: "Bulgaria (+ 359)" },
    { value: '+226', label: "Burkina Faso (+ 226)" },
    { value: '+257', label: "Burundi (+ 257)" },
    { value: '+855', label: "Cambodia (+ 855)" },
    { value: '+237', label: "Cameroon (+ 237)" },
    { value: '+1', label: "Canada (+ 001)" },
    { value: '+238', label: "Cape Verde (+ 238)" },
    { value: '+1', label: "Cayman Islands (+ 001)" },
    { value: '+236', label: "Central African Republic (+ 236)" },
    { value: '+235', label: "Chad (+ 235)" },
    { value: '+56', label: "Chile (+ 056)" },
    { value: '+86', label: "China (+ 086)" },
    { value: '+618', label: "Christmas Islands (+ 618)" },
    { value: '+61', label: "Cocos (Keeling) Islands (+ 061)" },
    { value: '+57', label: "Colombia (+ 057)" },
    { value: '+269', label: "Comoros (+ 269)" },
    { value: '+242', label: "Congo (+ 242)" },
    { value: '+243', label: "Congo, Democratic Republic of (+ 243)" },
    { value: '+682', label: "Cook Island (+ 682)" },
    { value: '+506', label: "Costa Rica (+ 506)" },
    { value: '+225', label: "Cote d'lvoire (+ 225)" },
    { value: '+385', label: "Croatia (+ 385)" },
    { value: '+357', label: "Cyprus (+ 357)" },
    { value: '+420', label: "Czech Republic (+ 420)" },
    { value: '+45', label: "Denmark (+ 045)" },
    { value: '+253', label: "Djibouti (+ 253)" },
    { value: '+1', label: "Dominica (+ 001)" },
    { value: '+1', label: "Dominican Republic (+ 001)" },
    { value: '+670', label: "East Timor (+ 670)" },
    { value: '+20', label: "Egypt (+ 020)" },
    { value: '+503', label: "El Salvador (+ 503)" },
    { value: '+593', label: "Ecuador (+ 593)" },
    { value: '+240', label: "Equatorial Guinea (+ 240)" },
    { value: '+291', label: "Eritrea (+ 291)" },
    { value: '+372', label: "Estonia (+ 372)" },
    { value: '+251', label: "Ethiopia (+ 251)" },
    { value: '+500', label: "Falkland Islands (+ 500)" },
    { value: '+298', label: "Faroe Islands (+ 298)" },
    { value: '+691', label: "Federated States of Micronesia (+ 691)" },
    { value: '+679', label: "Fiji (+ 679)" },
    { value: '+358', label: "Finland (+ 358)" },
    { value: '+33', label: "France (+ 033)" },
    { value: '+594', label: "French Guiana (+ 594)" },
    { value: '+689', label: "French Polynesia (+ 689)" },
    { value: '+596', label: "French Southern Territories (+ 596)" },
    { value: '+241', label: "Gabon (+ 241)" },
    { value: '+220', label: "Gambia (+ 220)" },
    { value: '+995', label: "Georgia (+ 995)" },
    { value: '+49', label: "Germany (+ 049)" },
    { value: '+233', label: "Ghana (+ 233)" },
    { value: '+350', label: "Gibraltar (+ 350)" },
    { value: '+30', label: "Greece (+ 030)" },
    { value: '+299', label: "Greenland (+ 299)" },
    { value: '+1', label: "Grenada (+ 001)" },
    { value: '+590', label: "Guadeloupe (+ 590)" },
    { value: '+1', label: "Guam (+ 001)" },
    { value: '+502', label: "Guatemala (+ 502)" },
    { value: '+224', label: "Guinea (+ 224)" },
    { value: '+245', label: "Guinea-Bissau (+ 245)" },
    { value: '+592', label: "Guyana (+ 592)" },
    { value: '+509', label: "Haiti (+ 509)" },
    { value: '+61', label: "Heard and Macdonald Islands (+ 061)" },
    { value: '+504', label: "Honduras (+ 504)" },
    { value: '+852', label: "Hong Kong (+ 852)" },
    { value: '+36', label: "Hungary (+ 036)" },
    { value: '+354', label: "Iceland (+ 354)" },
    { value: '+91', label: "India (+ 091)" },
    { value: '+62', label: "Indonesia (+ 062)" },
    { value: '+964', label: "Iraq (+ 964)" },
    { value: '+353', label: "Ireland (+ 353)" },
    { value: '+972', label: "Israel (+ 972)" },
    { value: '+39', label: "Italy (+ 039)" },
    { value: '+1', label: "Jamaica (+ 001)" },
    { value: '+81', label: "Japan (+ 081)" },
    { value: '+44', label: "Jersey (+ 044)" },
    { value: '+962', label: "Jordan (+ 962)" },
    { value: '+254', label: "Kenya (+ 254)" },
    { value: '+686', label: "Kiribati (+ 686)" },
    { value: '+850', label: "Korea, North (+ 850)" },
    { value: '+82', label: "Korea, South (+ 082)" },
    { value: '+965', label: "Kuwait (+ 965)" },
    { value: '+996', label: "Kyrgyzstan (+ 996)" },
    { value: '+856', label: "Laos (+ 856)" },
    { value: '+371', label: "Latvia (+ 371)" },
    { value: '+961', label: "Lebanon (+ 961)" },
    { value: '+266', label: "Lesotho (+ 266)" },
    { value: '+231', label: "Liberia (+ 231)" },
    { value: '+218', label: "Libya (+ 218)" },
    { value: '+423', label: "Liechtenstein (+ 423)" },
    { value: '+370', label: "Lithuania (+ 370)" },
    { value: '+352', label: "Luxembourg (+ 352)" },
    { value: '+853', label: "Macau (+ 853)" },
    { value: '+389', label: "Macedonia (Rep. of Fmr Yugoslav) (+ 389)" },
    { value: '+261', label: "Madagascar (+ 261)" },
    { value: '+265', label: "Malawi (+ 265)" },
    { value: '+60', label: "Malaysia (+ 060)" },
    { value: '+960', label: "Maldives (+ 960)" },
    { value: '+223', label: "Mali (+ 223)" },
    { value: '+356', label: "Malta (+ 356)" },
    { value: '+692', label: "Marshall Islands (+ 692)" },
    { value: '+596', label: "Martinique (+ 596)" },
    { value: '+222', label: "Mauritania (+ 222)" },
    { value: '+230', label: "Mauritius (+ 230)" },
    { value: '+269', label: "Mayotte (+ 269)" },
    { value: '+33', label: "Metropolitan France (+ 033)" },
    { value: '+52', label: "Mexico (+ 052)" },
    { value: '+373', label: "Moldova (+ 373)" },
    { value: '+377', label: "Monaco (+ 377)" },
    { value: '+976', label: "Mongolia (+ 976)" },
    { value: '+382', label: "Montenegro (+ 382)" },
    { value: '+1', label: "Montserrat (+ 001)" },
    { value: '+212', label: "Morocco (+ 212)" },
    { value: '+258', label: "Mozambique (+ 258)" },
    { value: '+95', label: "Myanmar (+ 095)" },
    { value: '+264', label: "Namibia (+ 264)" },
    { value: '+674', label: "Nauru (+ 674)" },
    { value: '+977', label: "Nepal (+ 977)" },
    { value: '+31', label: "Netherlands (+ 031)" },
    { value: '+599', label: "Netherlands Antilles (+ 599)" },
    { value: '+687', label: "New Caledonia (+ 687)" },
    { value: '+64', label: "New Zealand (+ 064)" },
    { value: '+505', label: "Nicaragua (+ 505)" },
    { value: '+227', label: "Niger (+ 227)" },
    { value: '+234', label: "Nigeria (+ 234)" },
    { value: '+683', label: "Niue (+ 683)" },
    { value: '+672', label: "Norfolk Island (+ 672)" },
    { value: '+1', label: "Northern Mariana Islands (+ 001)" },
    { value: '+47', label: "Norway (+ 047)" },
    { value: '+968', label: "Oman (+ 968)" },
    { value: '+92', label: "Pakistan (+ 092)" },
    { value: '+680', label: "Palau (+ 680)" },
    { value: '+970', label: "Palestinian Territory, Occupied (+ 970)" },
    { value: '+507', label: "Panama (+ 507)" },
    { value: '+675', label: "Papua New Guinea (+ 675)" },
    { value: '+595', label: "Paraguay (+ 595)" },
    { value: '+51', label: "Peru (+ 051)" },
    { value: '+63', label: "Philippines (+ 063)" },
    { value: '+872', label: "Pitcairn (+ 872)" },
    { value: '+48', label: "Poland (+ 048)" },
    { value: '+351', label: "Portugal (+ 351)" },
    { value: '+1', label: "Puerto Rico (+ 001)" },
    { value: '+974', label: "Qatar (+ 974)" },
    { value: '+262', label: "Reunion (+ 262)" },
    { value: '+40', label: "Romania (+ 040)" },
    { value: '+7', label: "Russia and Kazakhstan (+ 007)" },
    { value: '+250', label: "Rwanda (+ 250)" },
    { value: '+995', label: "S. Georgia and S. Sandwich Islands (+ 995)" },
    { value: '+684', label: "Samoa (+ 684)" },
    { value: '+378', label: "San Marino (+ 378)" },
    { value: '+239', label: "Sao Tome and Principe (+ 239)" },
    { value: '+966', label: "Saudi Arabia (+ 966)" },
    { value: '+221', label: "Senegal (+ 221)" },
    { value: '+381', label: "Serbia, Republic of (+ 381)" },
    { value: '+248', label: "Seychelles (+ 248)" },
    { value: '+232', label: "Sierra Leone (+ 232)" },
    { value: '+65', label: "Singapore (+ 065)" },
    { value: '+421', label: "Slovakia (+ 421)" },
    { value: '+386', label: "Slovenia (+ 386)" },
    { value: '+677', label: "Solomon Islands (+ 677)" },
    { value: '+252', label: "Somalia (+ 252)" },
    { value: '+27', label: "South Africa (+ 027)" },
    { value: '+211', label: "South Sudan (+ 211)" },
    { value: '+34', label: "Spain (+ 034)" },
    { value: '+94', label: "Sri Lanka (+ 094)" },
    { value: '+290', label: "St Helena (+ 290)" },
    { value: '+1', label: "St Kitts and Nevis (+ 001)" },
    { value: '+1', label: "St Lucia (+ 001)" },
    { value: '+508', label: "St Pierre and Miquelon (+ 508)" },
    { value: '+1', label: "St Vincent and the Grenadines (+ 001)" },
    { value: '+249', label: "Sudan (+ 249)" },
    { value: '+597', label: "Suriname (+ 597)" },
    { value: '+47', label: "Svalbard and Jan Mayen Islands (+ 047)" },
    { value: '+268', label: "Swaziland (+ 268)" },
    { value: '+46', label: "Sweden (+ 046)" },
    { value: '+41', label: "Switzerland (+ 041)" },
    { value: '+963', label: "Syria (+ 963)" },
    { value: '+886', label: "Taiwan (+ 886)" },
    { value: '+992', label: "Tajikistan (+ 992)" },
    { value: '+255', label: "Tanzania (+ 255)" },
    { value: '+66', label: "Thailand (+ 066)" },
    { value: '+228', label: "Togo (+ 228)" },
    { value: '+690', label: "Tokelau (+ 690)" },
    { value: '+676', label: "Tonga (+ 676)" },
    { value: '+1', label: "Trinidad and Tobago (+ 001)" },
    { value: '+216', label: "Tunisia (+ 216)" },
    { value: '+90', label: "Turkey (+ 090)" },
    { value: '+993', label: "Turkmenistan (+ 993)" },
    { value: '+1', label: "Turks and Caicos Islands (+ 001)" },
    { value: '+688', label: "Tuvalu (+ 688)" },
    { value: '+256', label: "Uganda (+ 256)" },
    { value: '+380', label: "Ukraine (+ 380)" },
    { value: '+971', label: "United Arab Emirates (+ 971)" },
    { value: '+44', label: "United Kingdom (+ 044)" },
    { value: '+1', label: "United States Minor Outlying Islands (+ 001)" },
    { value: '+598', label: "Uruguay (+ 598)" },
    { value: '+998', label: "Uzbekistan (+ 998)" },
    { value: '+678', label: "Vanuatu (+ 678)" },
    { value: '+39', label: "Vatican City (+ 039)" },
    { value: '+58', label: "Venezuela (+ 058)" },
    { value: '+84', label: "Vietnam (+ 084)" },
    { value: '+1', label: "Virgin Islands - British (+ 001)" },
    { value: '+340', label: "Virgin Islands - US (+ 340)" },
    { value: '+681', label: "Wallis and Futuna Islands (+ 681)" },
    { value: '+212', label: "Western Sahara (+ 212)" },
    { value: '+967', label: "Yemen (+ 967)" },
    { value: '+381', label: "Yugoslavia (+ 381)" },
    { value: '+243', label: "Zaire (+ 243)" },
    { value: '+260', label: "Zambia (+ 260)" },
    { value: '+263', label: "Zimbabwe (+ 263)" },
];

  const uniquePhoneCountryOptions = [{ value: '+33', label: 'France (+ 033)' }];

  const countryCodeShortNames: Record<string, string> = {
    '+1': 'US',
    '+33': 'FR',
    '+44': 'UK',
    '+49': 'DE',
    '+91': 'IN',
    '+92': 'PK',
    '+34': 'ES',
    '+39': 'IT',
    '+61': 'AU',
    '+971': 'AE',
  };

  const needsProfileCompletion = Boolean(firebaseUser?.emailVerified && !loadingProfile && !userProfile);
  usePostAuthRedirect(checkingSignup || verificationPending || needsProfileCompletion);
  const handleVerifiedEmailContinue = async () => {
    setError('');
    if (!firebaseUser) {
      setError('Please sign in again after verifying your email.');
      return;
    }

    setLoading(true);
    try {
      await reload(firebaseUser);
      if (!firebaseUser.emailVerified) {
        setError('Email is not verified yet. Open the verification link from your inbox, then try again.');
        return;
      }
      await firebaseUser.getIdToken(true);
      setPendingSignupRole(selectedRole);
      // Email/password accounts are created before verification, so the
      // initial registration cannot safely write the profile. Create it now,
      // after Firebase has refreshed the verified token.
      const normalizedPhone = phone.replace(/\D/g, '');
      const verifiedPhone = normalizedPhone ? `${countryCode}${normalizedPhone}` : '';
      await ensureUserProfile(firebaseUser, {
        fullName,
        phone: verifiedPhone,
        country: 'France',
        role: selectedRole,
      });
      await refreshProfile();
      const savedProfile = await getUserProfile(firebaseUser.uid);
      if (!savedProfile) {
        setError('Email verified, but the account profile could not be saved. Please try again; if this keeps happening, the Firebase project owner needs to check Firestore access.');
        return;
      }
      if (savedProfile.role !== selectedRole) {
        const existingRole = savedProfile.role === 'professional' ? 'Worker' : 'Client';
        const requestedRole = selectedRole === 'professional' ? 'Worker' : 'Client';
        setError(`This email already has a ${existingRole} profile. Signup cannot change it to ${requestedRole}; use a new email or ask an admin to change the existing account.`);
        return;
      }
      setVerificationPending(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check email verification.');
    } finally {
      setLoading(false);
    }
  };
  // Google Signup
  const handleGoogleSignUp = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    setCheckingSignup(true);

    try {
      setPendingSignupRole(selectedRole);
      const user = await signInWithGoogleAccount();
      const profile = await ensureUserProfile(user, {
        role: selectedRole,
        country: 'France',
      });

      if (profile.role !== selectedRole) {
        await logoutUser();
        await refreshProfile();
        const existingRole = profile.role === 'professional' ? 'Worker' : 'Client';
        const requestedRole = selectedRole === 'professional' ? 'Worker' : 'Client';
        setError(`This Google account already has a ${existingRole} profile. Signup as ${requestedRole} requires a different account or an admin role change.`);
        return;
      }

      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-up failed.');
    } finally {
      setCheckingSignup(false);
      setLoading(false);
    }
  };
  // Email Signup
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setError('');
    setNotice('');

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    const normalizedPhone = phone.replace(/\D/g, '');
    const fullPhone = normalizedPhone ? `${countryCode}${normalizedPhone}` : '';
    if (fullPhone && !isValidFrenchPhoneNumber(fullPhone)) {
      setError('Please enter a complete valid French phone number, for example +33 6 12 34 56 78.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      setPendingSignupRole(selectedRole);

      const user = await registerWithEmail({
        email,
        password,
        fullName,
        phone: fullPhone,
        country: 'France',
        role: selectedRole,
      });

      if (!user.emailVerified) {
        setVerificationPending(true);
        setNotice(
          'Account created! Please verify your email address using the link sent to your inbox.'
        );
        return;
      }

      await refreshProfile();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create account.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[480px] mx-auto px-3.5 sm:px-6 pt-5 pb-10">
      <div className="bc-surface rounded-2xl p-6 sm:p-7 space-y-5">

        {/* Heading */}
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--bc-text-primary)]">
            Create an Account
          </h1>

          <p className="text-xs text-[var(--bc-text-secondary)]">
            Join Kaarshud and get started today.
          </p>
        </div>

        {/* Account Type Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[var(--bc-text-secondary)]">
            {t('I want to join as a')}
          </label>

          <div className="grid grid-cols-2 gap-3">

            {/* Client */}
            <button
              type="button"
              disabled={loading}
              onClick={() => setSelectedRole('customer')}
              aria-pressed={selectedRole === 'customer'}
              className={`relative p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                selectedRole === 'customer'
                  ? 'border-[#2684FF] bg-[#2684FF]/10'
                  : 'border-[var(--bc-border)] hover:border-[#2684FF]/50'
              }`}
            >
              {selectedRole === 'customer' && (
                <CheckCircle2 className="absolute top-3 right-3 w-4 h-4 text-[#2684FF]" />
              )}

              <UserIcon
                className={`w-6 h-6 mb-3 ${
                  selectedRole === 'customer'
                    ? 'text-[#2684FF]'
                    : 'text-[var(--bc-text-secondary)]'
                }`}
              />

              <p className="font-bold text-sm text-[var(--bc-text-primary)]">
                {t('Client')}
              </p>

              <p className="text-[11px] leading-relaxed text-[var(--bc-text-secondary)] mt-1">
                {t('I want to hire professionals.')}
              </p>
            </button>

            {/* Worker */}
            <button
              type="button"
              disabled={loading}
              onClick={() => setSelectedRole('professional')}
              aria-pressed={selectedRole === 'professional'}
              className={`relative p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                selectedRole === 'professional'
                  ? 'border-[#2684FF] bg-[#2684FF]/10'
                  : 'border-[var(--bc-border)] hover:border-[#2684FF]/50'
              }`}
            >
              {selectedRole === 'professional' && (
                <CheckCircle2 className="absolute top-3 right-3 w-4 h-4 text-[#2684FF]" />
              )}

              <Briefcase
                className={`w-6 h-6 mb-3 ${
                  selectedRole === 'professional'
                    ? 'text-[#2684FF]'
                    : 'text-[var(--bc-text-secondary)]'
                }`}
              />

              <p className="font-bold text-sm text-[var(--bc-text-primary)]">
                {t('Worker')}
              </p>

              <p className="text-[11px] leading-relaxed text-[var(--bc-text-secondary)] mt-1">
                {t('I want to find jobs.')}
              </p>
            </button>

          </div>
        </div>

        {/* Google Signup */}
        <button
          type="button"
          onClick={handleGoogleSignUp}
          disabled={loading}
          className="bc-btn-secondary w-full flex items-center justify-center gap-3 px-4 py-3 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-50"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.05 21.2 7.23 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.03 14.03A7.22 7.22 0 0 1 4.65 12c0-.71.13-1.4.38-2.03V6.83H1.02A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.02 5.17l4.01-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.23 0 3.05 2.8 1.02 6.83l4.01 3.14c.98-2.95 3.73-5.22 6.97-5.22z"
            />
          </svg>

          <span>{t('Continue with Google')}</span>
        </button>

        {/* Divider */}
        <div className="relative flex items-center py-0.5">
          <div className="flex-1 border-t border-[var(--bc-border)]" />

          <span className="px-3 text-xs text-[var(--bc-text-secondary)]">
            {t('or with email')}
          </span>

          <div className="flex-1 border-t border-[var(--bc-border)]" />
        </div>

        {/* Registration Form */}
        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Full Name */}
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Full Name')}
            </label>

            <div className="relative">
              <UserIcon className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />

              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t('Your full name')}
                className="bc-input bc-input-icon"
              />
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Email')}
            </label>

            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />

              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="bc-input bc-input-icon"
              />
            </div>
          </div>

          {/* Phone */}
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Phone Number')}
            </label>

            <div className="grid grid-cols-[minmax(132px,0.85fr)_1.15fr] gap-2">
              <CustomSelect
                value={countryCode}
                onChange={setCountryCode}
                options={uniquePhoneCountryOptions}
                ariaLabel="Country calling code"
                selectedLabel={`${countryCodeShortNames[countryCode] || ''} ${countryCode}`.trim()}
                className="w-full phone-country-select"
              />
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="6 12 34 56 78"
                  className="bc-input bc-input-icon"
                />
              </div>
            </div>
          </div>

          {/* Passwords */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                {t('Password')}
              </label>

              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />

                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('Min 6 characters')}
                  className="bc-input bc-input-icon"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                {t('Confirm Password')}
              </label>

              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />

                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('Repeat password')}
                  className="bc-input bc-input-icon"
                />
              </div>
            </div>

          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EF5350]/10 border border-[#EF5350]/30 text-xs text-[#EF5350]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t(error)}</span>
            </div>
          )}

          {/* Notice */}
          {notice && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#00B96B]/10 border border-[#00B96B]/30 text-xs text-[#00B96B]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t(notice)}</span>
            </div>
          )}

          {(verificationPending || needsProfileCompletion) && (
            <button
              type="button"
              onClick={handleVerifiedEmailContinue}
              disabled={loading}
              className="bc-btn-secondary w-full px-4 py-3 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {loading ? t('Checking email...') : (verificationPending ? t("I've verified my email") : t('Finish account setup'))}
            </button>
          )}
          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="bc-btn-primary w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl disabled:opacity-50 text-sm font-semibold cursor-pointer"
          >
            <span>
              {loading ? t('Creating account...') : t('Create Account')}
            </span>

            <ArrowRight className="w-4 h-4" />
          </button>

        </form>

        {/* Footer */}
        <div className="pt-3 border-t border-[var(--bc-border)] text-center">
          <p className="text-xs text-[var(--bc-text-secondary)]">
            {t('Already have an account?')}{' '}
            <Link
              to="/login"
              className="text-[#2684FF] hover:underline font-medium"
            >
              {t('Log In')}
            </Link>
          </p>
        </div>

      </div>
    </div>
  );
}
