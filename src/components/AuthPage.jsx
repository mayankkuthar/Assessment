import { useState, useEffect, useRef } from 'react'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import { LANGUAGES } from '../constants/languages'
import { sortProfiles } from '../utils/profileOrder'
import { useLanguage } from '../contexts/LanguageContext'
import { useTranslatedContent } from '../hooks/useTranslatedContent'
import { getAgeCategory, MIN_SIGNUP_AGE, MAX_SIGNUP_AGE } from '../utils/age'
import { emptyGuardianConsent, isConsentComplete, saveGuardianConsent } from '../utils/guardianConsent'
import ParentGuardianConsent, { GUARDIAN_CONSENT_STRINGS, GUARDIAN_CONSENT_BLOCKED_MESSAGE } from './ParentGuardianConsent'
import { saveSession, shouldRunSilentCheck, startSso, takeSsoParams } from '../services/sso'

// The SSO effect must run once per page load, even under StrictMode.
let ssoStarted = false

const API_BASE = 'https://happimynd.com/new_api';

// Current Happi Mynd brand logo, served from the marketing site so the auth
// screen always shows the same mark as the rest of the platform.
const LOGO_SRC = 'https://happimynd.com/assets/Frontend/images/happimynd_logo.png';

// Product name. Deliberately kept out of UI_TEXT: it's a brand name, so it must
// render identically in every language rather than being machine-translated.
const APP_TITLE = 'Quizzard'

// Static copy for the auth screen. Everything here is translated into the
// user's selected language so the whole Sign-Up / Login flow is localized.
const UI_TEXT = {
  heroTitleTop: 'Insights That',
  heroTitleBottom: 'Inspire Growth.',
  heroSubtitle: 'Quick, engaging quizzes to help you discover more about yourself.',
  login: 'Login',
  signUp: 'Sign Up',
  forgotPassword: 'Forgot Password',
  userName: 'User Name',
  age: 'Age',
  agePlaceholder: 'Enter your age',
  ageMinorNotice: 'Since you are under 18, please review and acknowledge the consent statement below.',
  gender: 'Gender',
  selectGender: 'Select gender',
  genderMale: 'Male',
  genderFemale: 'Female',
  genderNonBinary: 'Non-binary',
  genderPreferNotToSay: 'Prefer not to say',
  preferredLanguage: 'Preferred Language',
  preferredLanguageHint: 'Your dashboard and quizzes will be shown in this language. You can change it later from your dashboard.',
  email: 'Email',
  registerAs: 'Register as',
  individual: 'Individual',
  viaCode: 'Via Code and Company',
  profile: 'Profile',
  selectProfile: 'Select a profile',
  loadingProfiles: 'Loading profiles...',
  companyCode: 'Company Code',
  resolvingCode: 'Resolving company code...',
  verifiedJoining: 'Verified: Joining',
  enterCompanyCode: 'Please enter the code provided by your company.',
  password: 'Password',
  signingUp: 'Signing Up...',
  loggingIn: 'Logging In...',
  noteLabel: 'Note:',
  profileNote: 'Your profile selection enables us to guide you better in the expert sessions. Make sure to select the correct profile that matches your role.',
  resetPassword: 'Reset Password',
  checkEmail: 'Check your email!',
  resetSentPre: "We've sent a password reset link to",
  resetSentPost: 'Click the link in the email to reset your password.',
  emailPlaceholder: 'Enter your email',
  passwordPlaceholder: 'Enter your password',
  namePlaceholder: 'Enter your name',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  newHere: 'New here?',
  continueWithHappimynd: 'Continue with HappiMynd',
  ssoHint: 'Log in or sign up with your HappiMynd mobile number and OTP. No password needed.',
  signingIn: 'Signing you in...',
  finishIntro: 'Almost done! Tell us a little about yourself to set up Quizzard.',
  legacyMatchHint: 'We found a Quizzard account with your email. Link it once to keep your quizzes and results.',
  newToQuizzard: "I'm new to Quizzard",
  haveAccount: 'I have a Quizzard account',
  linkHint: 'Used Quizzard before with an email and password? Enter them once to keep your quizzes and results. After that you will only need your mobile OTP.',
  linkAccount: 'Link my account',
  linking: 'Linking...',
  createAccount: 'Create my Quizzard account',
  creating: 'Creating...',
  startOver: 'Use a different HappiMynd number',
  uspLanguagesTitle: '35+ Languages',
  uspLanguagesText: "Take quizzes in a language you're comfortable with.",
  uspQuizzesTitle: 'Under 60 Seconds',
  uspQuizzesText: 'Quick quizzes designed to fit into your day.',
  uspProfilesTitle: '25+ Lifestyle Quizzes',
  uspProfilesText: 'Explore different aspects of your personality and life.',
  uspReportsTitle: 'Instant Insights',
  uspReportsText: 'See your results as soon as you complete a quiz.',
};

// Line icons for the USP strip. Inline (rather than an icon package) so they
// inherit currentColor and stay crisp on the gradient tiles.
const iconProps = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const GlobeIcon = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18" />
  </svg>
);

const BoltIcon = () => (
  <svg {...iconProps}>
    <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
  </svg>
);

const TargetIcon = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.5" />
  </svg>
);

const ChartIcon = () => (
  <svg {...iconProps}>
    <path d="M3 21h18" />
    <path d="M7 21V11M12 21V4M17 21v-6" />
  </svg>
);

// Field affordances: a tinted chip inside each input, plus the password reveal.
const UserIcon = () => (
  <svg {...iconProps}>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const MailIcon = () => (
  <svg {...iconProps}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="m3.5 7 8.5 6 8.5-6" />
  </svg>
);

const LockIcon = () => (
  <svg {...iconProps}>
    <rect x="4" y="10.5" width="16" height="10.5" rx="2.5" />
    <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
  </svg>
);

const LanguageIcon = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18" />
  </svg>
);

const CalendarIcon = () => (
  <svg {...iconProps}>
    <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
    <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
  </svg>
);

const UsersIcon = () => (
  <svg {...iconProps}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 21v-1.5A4.5 4.5 0 0 1 7 15h4a4.5 4.5 0 0 1 4.5 4.5V21" />
    <path d="M16.5 8.5a3 3 0 1 1 2.7 4.35M21.5 21v-1.2a4 4 0 0 0-3-3.87" />
  </svg>
);

const BuildingIcon = () => (
  <svg {...iconProps}>
    <rect x="4" y="3" width="16" height="18" rx="2" />
    <path d="M9 8h1M14 8h1M9 12h1M14 12h1M10 21v-4h4v4" />
  </svg>
);

const EyeIcon = () => (
  <svg {...iconProps}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = () => (
  <svg {...iconProps}>
    <path d="M10.6 6.2A9.9 9.9 0 0 1 12 6c6.4 0 10 6 10 6a17.6 17.6 0 0 1-3.4 4.1M6.6 7.9A17.6 17.6 0 0 0 2 12s3.6 6 10 6a9.7 9.7 0 0 0 4.1-.9" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    <path d="m3 3 18 18" />
  </svg>
);

// Value props shown under the sign-in block. Titles carry the headline number,
// so the description stays a single sentence that translates cleanly.
// Tab order drives both the header strip and every `tab === n` branch below.
// Shown after the first HappiMynd sign-in, when there is no Quizzard account yet.
const TAB_LINK = 0;
const TAB_SIGNUP = 1;

const TABS = [
  { id: TAB_SIGNUP, label: 'newToQuizzard' },
  { id: TAB_LINK, label: 'haveAccount' },
];

const GENDER_VALUES = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];

const USP_CARDS = [
  { id: 'languages', icon: <GlobeIcon />, title: 'uspLanguagesTitle', text: 'uspLanguagesText' },
  { id: 'quizzes', icon: <BoltIcon />, title: 'uspQuizzesTitle', text: 'uspQuizzesText' },
  { id: 'profiles', icon: <TargetIcon />, title: 'uspProfilesTitle', text: 'uspProfilesText' },
  { id: 'reports', icon: <ChartIcon />, title: 'uspReportsTitle', text: 'uspReportsText' },
];

function AuthPage() {
  const { language, setLanguage } = useLanguage()
  const [tab, setTab] = useState(0)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [userName, setUserName] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState('')
  const [profile, setProfile] = useState('')
  // Guardian consent, required only while the signer is 13-17 (derived from
  // the entered age below) — never a manually-picked minor/adult toggle.
  const [guardianConsent, setGuardianConsent] = useState(emptyGuardianConsent())
  const [showGuardianValidation, setShowGuardianValidation] = useState(false)
  const ageNum = age.trim() ? Number(age) : null
  const ageCategory = getAgeCategory(ageNum)
  const isMinor = ageCategory === 'minor'
  // Preferred language chosen during Sign-Up. Seeded from (and kept in sync
  // with) the app-wide language so the choice carries into the dashboard.
  const [preferredLanguage, setPreferredLanguage] = useState(language)
  const [registrationType, setRegistrationType] = useState('individual')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [profiles, setProfiles] = useState([])
  const [loadingProfiles, setLoadingProfiles] = useState(false)

  // Onboarding Code State
  const [onboardingCode, setOnboardingCode] = useState('')
  const [verifyingCode, setVerifyingCode] = useState(false)
  const [verifiedOrgName, setVerifiedOrgName] = useState('')
  const [codeVerificationError, setCodeVerificationError] = useState('')

  // Verify user code with debounce
  useEffect(() => {
    if (!onboardingCode.trim()) {
      setVerifiedOrgName('')
      setCodeVerificationError('')
      setVerifyingCode(false)
      return
    }

    const verifyCode = async () => {
      setVerifyingCode(true)
      setCodeVerificationError('')
      setVerifiedOrgName('')
      try {
        const response = await fetch(`${API_BASE}/auth/verify-code?code=${encodeURIComponent(onboardingCode.trim())}`, {
          headers: { 'ngrok-skip-browser-warning': 'true' }
        })
        if (response.ok) {
          const data = await response.json()
          setVerifiedOrgName(data.name)
          if (data.flow === 'pre_existing' || (data.email && data.userName)) {
            if (data.email && !email.trim()) setEmail(data.email)
            if (data.userName && !userName.trim()) setUserName(data.userName)
          }
        } else {
          const errData = await response.json()
          setCodeVerificationError(errData.error || 'Invalid user code')
        }
      } catch (err) {
        console.error('Error verifying code:', err)
        setCodeVerificationError('Failed to connect to verification service')
      } finally {
        setVerifyingCode(false)
      }
    }

    const debounceTimer = setTimeout(() => {
      verifyCode()
    }, 500)

    return () => clearTimeout(debounceTimer)
  }, [onboardingCode])

  // Fetch available profiles from the database
  useEffect(() => {
    const fetchProfiles = async () => {
      setLoadingProfiles(true)
      try {
        const response = await fetch(`${API_BASE}/profiles`, {
          headers: { 'ngrok-skip-browser-warning': 'true' }
        })
        if (response.ok) {
          const profilesData = await response.json()
          setProfiles(profilesData)
        }
      } catch (err) {
        console.error('Error fetching profiles:', err)
      } finally {
        setLoadingProfiles(false)
      }
    }

    fetchProfiles()
  }, [])

  // Auto-clear error messages after 5 seconds
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const errorRef = useRef(null);
  const codeErrorRef = useRef(null);

  // Auto-scroll to error banner whenever error state changes
  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [error]);

  // Auto-scroll to code verification error whenever codeVerificationError changes
  useEffect(() => {
    if (codeVerificationError && codeErrorRef.current) {
      codeErrorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [codeVerificationError]);

  // Auto-clear success messages after 3 seconds
  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => {
        setSuccess('');
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  const handleRegistrationTypeChange = (type) => {
    setRegistrationType(type);
    setProfile('');
    if (type === 'individual') {
      setOnboardingCode('');
      setVerifiedOrgName('');
      setCodeVerificationError('');
    }
  };

  // ---- HappiMynd SSO ---------------------------------------------------
  // 'start': "Continue with HappiMynd" | 'busy': redirecting / exchanging the
  // code | 'new': signed in to HappiMynd but no Quizzard account yet.
  const [stage, setStage] = useState('start')
  const [pendingToken, setPendingToken] = useState('')
  const [legacyMatch, setLegacyMatch] = useState(false)

  const postJson = async (path, body) => {
    const response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.error) {
      throw new Error(result.error || `Request failed (${response.status})`);
    }
    return result;
  };

  const finishSignIn = (result) => {
    const savedLang = result.user.preferredLanguage || result.user.preferred_language;
    if (savedLang) setLanguage(savedLang);
    saveSession(result.user, result.token);
    // Reload so the app starts with the signed-in user.
    window.location.reload();
  };

  // Coming back from happimynd.com/v2/sso with a one-time code, or (first
  // visit in this tab) silently checking whether the user is logged in there.
  useEffect(() => {
    if (ssoStarted) return; // StrictMode runs effects twice in dev
    ssoStarted = true;

    const { code, error: ssoError } = takeSsoParams();
    if (code) {
      setStage('busy');
      postJson('/auth/sso', { code })
        .then((result) => {
          if (result.status === 'signed_in') {
            finishSignIn(result);
            return;
          }
          const who = result.identity || {};
          setPendingToken(result.pendingToken);
          setLegacyMatch(Boolean(result.legacyEmailMatch));
          if (who.name) setUserName(String(who.name));
          if (who.age) setAge(String(who.age));
          if (who.gender) {
            const match = GENDER_VALUES.find((g) => g.toLowerCase() === String(who.gender).toLowerCase());
            if (match) setGender(match);
          }
          if (who.email) setEmail(String(who.email));
          setTab(result.legacyEmailMatch ? TAB_LINK : TAB_SIGNUP);
          setStage('new');
        })
        .catch((err) => {
          setError(err.message || 'Sign-in failed. Please try again.');
          setStage('start');
        });
      return;
    }
    if (!ssoError && shouldRunSilentCheck()) {
      setStage('busy');
      startSso({ silent: true });
    }
  }, []);

  const handleRegister = async () => {
    setError('')
    if (!userName.trim()) {
      setError(UI_TEXT.enterUserName);
      return;
    }
    if (!age.trim() || isNaN(ageNum) || ageNum < MIN_SIGNUP_AGE || ageNum > MAX_SIGNUP_AGE) {
      setError(`Please enter a valid age (${MIN_SIGNUP_AGE}-${MAX_SIGNUP_AGE}).`);
      return;
    }
    if (!profile || !profile.trim()) {
      setError(UI_TEXT.selectProfileError);
      return;
    }
    // Users aged 13-17 must acknowledge the Parent/Guardian consent first.
    if (isMinor && !isConsentComplete(guardianConsent)) {
      setShowGuardianValidation(true);
      setError(GUARDIAN_CONSENT_BLOCKED_MESSAGE);
      return;
    }
    const trimmedCode = registrationType === 'company' ? onboardingCode.trim() : '';
    if (registrationType === 'company' && (!trimmedCode || !verifiedOrgName)) {
      setError(trimmedCode ? 'The company code entered is not valid. Clear it to sign up individually.' : UI_TEXT.enterCompanyCodeError);
      return;
    }

    setLoading(true)
    try {
      const result = await postJson('/auth/sso/register', {
        pendingToken,
        userName: userName.trim(),
        age: ageNum,
        ...(gender ? { gender } : {}),
        profile,
        userCode: trimmedCode || null,
      });
      setLanguage(preferredLanguage);
      if (isMinor && result.user && result.user.email) {
        saveGuardianConsent(result.user.email, { ...guardianConsent, age: ageNum });
      }
      finishSignIn(result);
    } catch (err) {
      setError(err.message || 'Could not create your account. Please try again.');
      setLoading(false);
    }
  };

  const handleLink = async () => {
    setError('')
    setLoading(true)
    try {
      finishSignIn(await postJson('/auth/sso/link', { pendingToken, email: email.trim(), password }));
    } catch (err) {
      setError(err.message || 'Could not link that account. Please try again.');
      setLoading(false);
    }
  };

  // Switching between "new" and "link" keeps the details pre-filled from HappiMynd.
  const handleTabChange = (newValue) => {
    setTab(newValue);
    if (newValue !== tab) {
      setPassword('');
      setShowPassword(false);
      setShowGuardianValidation(false);
      setError('');
      setSuccess('');
    }
  };

  // Translate all static copy plus whatever dynamic strings are currently on
  // screen (errors, success messages, the resolved org name, profile options).
  const authTexts = [
    ...Object.values(UI_TEXT),
    ...GUARDIAN_CONSENT_STRINGS,
    error,
    success,
    codeVerificationError,
    verifiedOrgName,
    ...profiles.map((p) => p.name),
  ].filter((s) => typeof s === 'string' && s !== '');
  const { tx } = useTranslatedContent(authTexts);
  const t = (key) => tx(UI_TEXT[key]);
  return (
    <div className="auth-page">
      <div className="auth-frame">
        <div className="auth-main">
          {/* ---- hero ------------------------------------------------- */}
          <section className="auth-hero">
            <div className="auth-hero__copy">
              <h1 className="auth-hero__title">
                {t('heroTitleTop')}
                <span className="auth-hero__title-accent">{t('heroTitleBottom')}</span>
              </h1>
              <p className="auth-hero__subtitle">{t('heroSubtitle')}</p>
            </div>

            {/* Illustration only — the copy above already carries the message,
                so it stays out of the accessibility tree. */}
            <div className="auth-hero__stage">
              <img
                className="auth-hero__mascot"
                src="/happimynd_mascot_laptop.png"
                alt=""
                aria-hidden="true"
              />
            </div>
          </section>

          {/* ---- login card ------------------------------------------- */}
          <div className="auth-form-card">
            <div className="auth-form-card__brand">
              <img className="auth-form-card__logo" src={LOGO_SRC} alt="Happi Mynd" />
            </div>

            {/* h2: the hero headline is the page's h1. */}
            <h2 className="auth-form-card__title">{APP_TITLE}</h2>

            {stage !== 'new' ? (
              <div>
                {error && <div className="auth-alert auth-alert--error" role="alert">{tx(error)}</div>}
                <button
                  type="button"
                  className="auth-submit"
                  disabled={stage === 'busy'}
                  onClick={() => { setStage('busy'); startSso(); }}
                >
                  {stage === 'busy' ? t('signingIn') : t('continueWithHappimynd')}
                </button>
                <p className="auth-footnote">{t('ssoHint')}</p>
              </div>
            ) : (
              <>
                <p className="auth-note">{t(legacyMatch ? 'legacyMatchHint' : 'finishIntro')}</p>

                <div className="auth-tabs" role="tablist" aria-label={APP_TITLE}>
                  {TABS.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      id={`auth-tab-${id}`}
                      aria-selected={tab === id}
                      aria-controls="auth-tabpanel"
                      className={`auth-tab${tab === id ? ' auth-tab--active' : ''}`}
                      onClick={() => handleTabChange(id)}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>

                <div id="auth-tabpanel" role="tabpanel" aria-labelledby={`auth-tab-${tab}`}>
                  {tab === TAB_LINK ? (
                    /* ---- Link an old email + password account, once ---- */
                    <form onSubmit={(e) => { e.preventDefault(); handleLink(); }}>
                      {error && <div className="auth-alert auth-alert--error" role="alert">{tx(error)}</div>}
                      <p className="auth-field__hint">{t('linkHint')}</p>
                  <div className="auth-field">
                    <label className="auth-field__label" htmlFor="auth-email">{t('email')}</label>
                    <div className="auth-field__control">
                      <span className="auth-field__icon" aria-hidden="true"><MailIcon /></span>
                      <input
                        id="auth-email"
                        className="auth-input"
                        type="email"
                        autoComplete="username"
                        placeholder={t('emailPlaceholder')}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="auth-field">
                    <label className="auth-field__label" htmlFor="auth-password">{t('password')}</label>
                    <div className="auth-field__control">
                      <span className="auth-field__icon" aria-hidden="true"><LockIcon /></span>
                      <input
                        id="auth-password"
                        className="auth-input"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder={t('passwordPlaceholder')}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="auth-reveal"
                        onClick={() => setShowPassword((shown) => !shown)}
                        aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                        aria-pressed={showPassword}
                      >
                        {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                      </button>
                    </div>
                  </div>
                      <button type="submit" className="auth-submit" disabled={loading || !email.trim() || !password}>
                        {loading ? t('linking') : t('linkAccount')}
                      </button>
                    </form>
                  ) : (
                    /* ---- New to Quizzard: a few profile details ---- */
                    <form onSubmit={(e) => { e.preventDefault(); handleRegister(); }}>
                      {error && <div className="auth-alert auth-alert--error" role="alert">{tx(error)}</div>}
                      <div className="auth-field">
                        <label className="auth-field__label" htmlFor="auth-name">{t('userName')}</label>
                        <div className="auth-field__control">
                          <span className="auth-field__icon" aria-hidden="true"><UserIcon /></span>
                          <input
                            id="auth-name"
                            className="auth-input"
                            type="text"
                            autoComplete="name"
                            placeholder={t('namePlaceholder')}
                            value={userName}
                            onChange={(e) => setUserName(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <div className="auth-field">
                        <label className="auth-field__label" htmlFor="auth-age">{t('age')}</label>
                        <div className="auth-field__control">
                          <span className="auth-field__icon" aria-hidden="true"><CalendarIcon /></span>
                          <input
                            id="auth-age"
                            className="auth-input"
                            type="number"
                            min={MIN_SIGNUP_AGE}
                            max={MAX_SIGNUP_AGE}
                            autoComplete="off"
                            placeholder={t('agePlaceholder')}
                            value={age}
                            onChange={(e) => setAge(e.target.value)}
                            required
                          />
                        </div>
                        {isMinor && (
                          <p className="auth-field__hint auth-field__hint--success">{t('ageMinorNotice')}</p>
                        )}
                      </div>

                      {isMinor && (
                        <ParentGuardianConsent
                          value={guardianConsent}
                          onChange={setGuardianConsent}
                          showValidation={showGuardianValidation}
                          tx={tx}
                        />
                      )}

                      <div className="auth-field">
                        <label className="auth-field__label" htmlFor="auth-gender">{t('gender')}</label>
                        <div className="auth-field__control">
                          <span className="auth-field__icon" aria-hidden="true"><UsersIcon /></span>
                          <select
                            id="auth-gender"
                            className="auth-select"
                            value={gender}
                            onChange={(e) => setGender(e.target.value)}
                          >
                            <option value="">{t('selectGender')}</option>
                            <option value="Male">{t('genderMale')}</option>
                            <option value="Female">{t('genderFemale')}</option>
                            <option value="Non-binary">{t('genderNonBinary')}</option>
                            <option value="Prefer not to say">{t('genderPreferNotToSay')}</option>
                          </select>
                        </div>
                      </div>

                      <div className="auth-field">
                        <label className="auth-field__label" htmlFor="auth-language">{t('preferredLanguage')}</label>
                        <div className="auth-field__control">
                          <span className="auth-field__icon" aria-hidden="true"><LanguageIcon /></span>
                          <select
                            id="auth-language"
                            className="auth-select"
                            value={preferredLanguage}
                            onChange={(e) => {
                              setPreferredLanguage(e.target.value);
                              // Keep the app-wide language in sync so the choice
                              // is reflected everywhere immediately.
                              setLanguage(e.target.value);
                            }}
                          >
                            {LANGUAGES.map((l) => (
                              <option key={l.code} value={l.code}>{l.label}</option>
                            ))}
                          </select>
                        </div>
                        <p className="auth-field__hint">{t('preferredLanguageHint')}</p>
                      </div>
                      <fieldset className="auth-field auth-fieldset">
                        <legend className="auth-field__label">{t('registerAs')}</legend>
                        <div className="auth-choices">
                          <label className={`auth-choice${registrationType === 'individual' ? ' auth-choice--selected' : ''}`}>
                            <input
                              type="radio"
                              name="registrationType"
                              value="individual"
                              checked={registrationType === 'individual'}
                              onChange={() => handleRegistrationTypeChange('individual')}
                            />
                            <span>{t('individual')}</span>
                          </label>
                          <label className={`auth-choice${registrationType === 'company' ? ' auth-choice--selected' : ''}`}>
                            <input
                              type="radio"
                              name="registrationType"
                              value="company"
                              checked={registrationType === 'company'}
                              onChange={() => handleRegistrationTypeChange('company')}
                            />
                            <span>{t('viaCode')}</span>
                          </label>
                        </div>
                      </fieldset>

                      <div className="auth-field">
                        <label className="auth-field__label" htmlFor="auth-profile">{t('profile')}</label>
                        <div className="auth-field__control">
                          <span className="auth-field__icon" aria-hidden="true"><TargetIcon /></span>
                          <select
                            id="auth-profile"
                            className="auth-select"
                            value={profile}
                            onChange={(e) => setProfile(e.target.value)}
                            required
                            disabled={loadingProfiles}
                          >
                            <option value="" disabled>{t('selectProfile')}</option>
                            {loadingProfiles ? (
                              <option disabled>{t('loadingProfiles')}</option>
                            ) : (
                              sortProfiles(profiles)
                                .filter((profileItem) =>
                                  profileItem.name &&
                                  profileItem.name.toLowerCase() !== 'solv' &&
                                  profileItem.name.toLowerCase() !== 'individual' &&
                                  profileItem.name.toLowerCase() !== 'general'
                                )
                                .map((profileItem) => (
                                  <option key={profileItem.id} value={profileItem.name}>
                                    {tx(profileItem.name)}
                                  </option>
                                ))
                            )}
                          </select>
                        </div>
                      </div>

                      {registrationType === 'company' && (
                        <div className="auth-field">
                          <label className="auth-field__label" htmlFor="auth-code">{t('companyCode')}</label>
                          <div className="auth-field__control">
                            <span className="auth-field__icon" aria-hidden="true"><BuildingIcon /></span>
                            <input
                              id="auth-code"
                              className="auth-input auth-input--code"
                              type="text"
                              placeholder="e.g. AB12CD"
                              value={onboardingCode}
                              onChange={(e) => setOnboardingCode(e.target.value)}
                              required
                            />
                          </div>

                          {/* Real-time verification feedback */}
                          <p className="auth-field__hint" aria-live="polite">
                            {verifyingCode && t('resolvingCode')}
                            {!verifyingCode && verifiedOrgName && (
                              <span className="auth-field__hint--success">
                                ✅ {t('verifiedJoining')} <strong>{tx(verifiedOrgName)}</strong>
                              </span>
                            )}
                            {!verifyingCode && codeVerificationError && (
                              <span className="auth-field__hint--error">❌ {tx(codeVerificationError)}</span>
                            )}
                            {!verifyingCode && !verifiedOrgName && !codeVerificationError && !onboardingCode.trim() &&
                              t('enterCompanyCode')}
                          </p>
                        </div>
                      )}
                      <button
                        type="submit"
                        className="auth-submit"
                        disabled={
                          loading ||
                          !userName.trim() ||
                          !age.trim() ||
                          !profile ||
                          (registrationType === 'company' && (!onboardingCode.trim() || !verifiedOrgName))
                        }
                      >
                        {loading ? t('creating') : t('createAccount')}
                      </button>
                      <p className="auth-note">
                        <strong>{t('noteLabel')}</strong> {t('profileNote')}
                      </p>
                    </form>
                  )}
                </div>

                <p className="auth-footnote">
                  <button type="button" className="auth-link" onClick={() => startSso()}>
                    {t('startOver')}
                  </button>
                </p>
              </>
            )}
          </div>
        </div>

        {/* ---- USP strip ---------------------------------------------- */}
        <ul className="auth-usps">
          {USP_CARDS.map(({ id, icon, title, text }) => (
            <li key={id} className="usp-card">
              <span className="usp-card__icon" aria-hidden="true">{icon}</span>
              <h2 className="usp-card__title">{t(title)}</h2>
              <p className="usp-card__text">{t(text)}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default AuthPage
