import React, { useEffect, useState, useRef } from 'react';
import {
  Volume2,
  VolumeX,
  ArrowRight,
  Activity,
  FileText,
  AlertCircle,
  CheckCircle2,
  Languages,
  Check,
} from 'lucide-react';
import { AppLanguage, VoiceService, VoiceSpeed } from '../services/voiceService';
import { LiveVoiceService } from '../services/liveVoiceService';
import { VerifiedUpiScreenshot } from '../types/clinical';
import { ThriveFlourishLogo } from './ThriveFlourishLogo';
import { UpiScreenshotUploader } from './UpiScreenshotUploader';

interface DepressionIntroScreenProps {
  lang: AppLanguage;
  speechSpeed: VoiceSpeed;
  voiceIntroEnabled: boolean;
  onToggleVoiceIntro: (enabled: boolean) => void;
  onLanguageChange?: (newLang: AppLanguage) => void;
  onStartDepressionTest: () => void;
  verifiedScreenshot?: VerifiedUpiScreenshot | null;
  onScreenshotVerified?: (verified: VerifiedUpiScreenshot) => void;
  onScreenshotRemoved?: () => void;
  hasAlreadyPaid?: boolean;
  isPaymentExemptAdmin?: boolean;
}

export const DepressionIntroScreen: React.FC<DepressionIntroScreenProps> = ({
  lang,
  speechSpeed,
  voiceIntroEnabled,
  onToggleVoiceIntro,
  onLanguageChange,
  onStartDepressionTest,
  verifiedScreenshot = null,
  onScreenshotVerified,
  onScreenshotRemoved,
  hasAlreadyPaid = false,
  isPaymentExemptAdmin = false,
}) => {
  const [isSpeakingIntro, setIsSpeakingIntro] = useState(false);
  const [voicePlaybackStatus, setVoicePlaybackStatus] = useState<'ready' | 'playing' | 'paused' | 'blocked'>('ready');
  const [audioPlaybackNotice, setAudioPlaybackNotice] = useState<string | null>(null);
  const isCancelledRef = useRef(false);
  const userStoppedManuallyRef = useRef(false);
  const autoplayBlockedRef = useRef(false);
  const pausedByVisibilityRef = useRef(false);
  const currentSegmentIndexRef = useRef(0);
  const introTokenRef = useRef(0);
  const isSpeakingIntroRef = useRef(false);
  const hasActuallyStartedSpeakingRef = useRef(false);
  const lastSpokenLangRef = useRef<AppLanguage | null>(null);
  const retryTimerRef = useRef<any>(null);
  const isStartingTestRef = useRef(false);

  const stopIntroductionImmediately = () => {
    userStoppedManuallyRef.current = true;
    isCancelledRef.current = true;
    autoplayBlockedRef.current = false;
    pausedByVisibilityRef.current = false;
    currentSegmentIndexRef.current = 0;
    hasActuallyStartedSpeakingRef.current = true;
    introTokenRef.current++;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    isSpeakingIntroRef.current = false;
    setIsSpeakingIntro(false);
    setVoicePlaybackStatus('ready');
    setAudioPlaybackNotice(null);
    VoiceService.cancel(false);
    VoiceService.stopListening();
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {}
    try {
      LiveVoiceService.interruptSpeech();
    } catch {}
  };

  // Strict UPI Payment Screenshot Upload State
  const [screenshotError, setScreenshotError] = useState(false);
  const screenshotSectionRef = useRef<HTMLDivElement | null>(null);

  // Mandatory Consent Toggle State: OFF by default
  const [consentAgreed, setConsentAgreed] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const consentSectionRef = useRef<HTMLDivElement | null>(null);

  const hasVerifiedPaymentProof = Boolean(
    isPaymentExemptAdmin || verifiedScreenshot?.verified || hasAlreadyPaid
  );

  const handleToggleConsent = () => {
    setConsentAgreed((prev) => {
      const next = !prev;
      if (next) {
        setConsentError(false);
      }
      return next;
    });
  };

  // Exact introduction text required by specification (consent-only for payment-exempt admin):
  const introTextEn = isPaymentExemptAdmin
    ? `Welcome to the ADHD Test.

Before beginning this assessment, please switch on the Mandatory Consent toggle below before proceeding.

I will guide you through the questions and options one at a time. Please choose the answer that best describes each item.

When you are ready and have provided consent, select Start ADHD Test to begin.`
    : `Welcome to the ADHD Test.

Before beginning this assessment, please note three mandatory requirements:
1. Payment must be completed before starting the test.
2. Upload a screenshot of your successful payment as proof of payment.
3. Switch on the Mandatory Consent toggle before proceeding.

The test can only be started after completing all three requirements: payment, payment screenshot upload, and mandatory consent.

I will guide you through the questions and options one at a time. Please choose the answer that best describes each item.

When you are ready and have completed all three requirements, select Start ADHD Test to begin.`;

  const introTextHi = isPaymentExemptAdmin
    ? `एडीएचडी टेस्ट (ADHD Test) में आपका स्वागत है।

इस मूल्यांकन को शुरू करने से पहले, कृपया आगे बढ़ने के लिए अनिवार्य सहमति (Mandatory Consent) के टॉगल को चालू करें।

मैं एक-एक करके सभी प्रश्नों और विकल्पों में आपका मार्गदर्शन करूंगी। कृपया वह उत्तर चुनें जो प्रत्येक कथन को सबसे अच्छी तरह दर्शाता हो।

जब आप तैयार हों और सहमति दे दें, शुरू करने के लिए Start ADHD Test चुनें।`
    : `एडीएचडी टेस्ट (ADHD Test) में आपका स्वागत है।

इस मूल्यांकन को शुरू करने से पहले, कृपया तीन अनिवार्य आवश्यकताएं ध्यानपूर्वक पूरी करें:
1. टेस्ट शुरू करने से पहले शुल्क भुगतान पूरा करना आवश्यक है।
2. भुगतान के प्रमाण के रूप में सफल भुगतान का स्क्रीनशॉट अपलोड करें।
3. आगे बढ़ने से पहले अनिवार्य सहमति (Mandatory Consent) के टॉगल को चालू करें।

यह टेस्ट केवल इन तीनों आवश्यकताओं—भुगतान, भुगतान का स्क्रीनशॉट अपलोड, और अनिवार्य सहमति—के पूरा होने के बाद ही शुरू किया जा सकता है।

मैं एक-एक करके सभी प्रश्नों और विकल्पों में आपका मार्गदर्शन करूंगी। कृपया वह उत्तर चुनें जो प्रत्येक कथन को सबसे अच्छी तरह दर्शाता हो।

जब आप तैयार हों और तीनों आवश्यकताएं पूरी कर लें, शुरू करने के लिए Start ADHD Test चुनें।`;

  const introTextAs = isPaymentExemptAdmin
    ? `এডিএইচডি টেষ্ট (ADHD Test)-লৈ স্বাগতম।

এই মূল্যায়ন আৰম্ভ কৰাৰ পূৰ্বে, অনুগ্ৰহ কৰি আগবাঢ়িবলৈ বাধ্যতামূলক সন্মতিৰ (Mandatory Consent) টগলটো অন কৰক।

মই এটা এটাকৈ প্ৰশ্ন আৰু সকলো উপলব্ধ বিকল্পত আপোনাক সহায় কৰিম।

যেতিয়া আপুনি সাজু হয় আৰু সন্মতি দিয়ে, আৰম্ভ কৰিবলৈ Start ADHD Test নিৰ্বাচন কৰক।`
    : `এডিএইচডি টেষ্ট (ADHD Test)-লৈ স্বাগতম।

এই মূল্যায়ন আৰম্ভ কৰাৰ পূৰ্বে, অনুগ্ৰহ কৰি তিনিটা চৰ্ত পূৰণ কৰাটো বাধ্যতামূলক:
১. পৰীক্ষা আৰম্ভ কৰাৰ পূৰ্বে মাচুল পৰিশোধ সম্পূৰ্ণ কৰিব লাগিব।
২. মাচুল পৰিশোধৰ প্ৰমাণ হিচাপে সফল পৰিশোধৰ স্ক্ৰীণশ্বট আপলোড কৰক।
৩. আগবাঢ়িবলৈ বাধ্যতামূলক সন্মতিৰ (Mandatory Consent) টগলটো অন কৰক।

মাচুল পৰিশোধ, স্ক্ৰীণশ্বট আপলোড আৰু বাধ্যতামূলক সন্মতি—এই তিনিওটা প্ৰয়োজনীয়তা সম্পূৰ্ণ কৰাৰ পাছতহে টেষ্ট আৰম্ভ কৰিব পাৰিব।

মই এটা এটাকৈ প্ৰশ্ন আৰু সকলো উপলব্ধ বিকল্পত আপোনাক সহায় কৰিম।

যেতিয়া আপুনি সাজু হয় আৰু তিনিওটা চৰ্ত পূৰণ কৰে, আৰম্ভ কৰিবলৈ Start ADHD Test নিৰ্বাচন কৰক।`;

  const effectiveIntroText =
    lang === 'hi' ? introTextHi : lang === 'as' ? introTextAs : introTextEn;

  const getIntroSegments = (): string[] => {
    if (isPaymentExemptAdmin) {
      if (lang === 'hi') {
        return [
          'एडीएचडी टेस्ट में आपका स्वागत है।',
          'इस मूल्यांकन को शुरू करने से पहले, कृपया आगे बढ़ने के लिए अनिवार्य सहमति यानी Mandatory Consent के टॉगल को चालू करें।',
          'मैं एक-एक करके सभी प्रश्नों और विकल्पों में आपका मार्गदर्शन करूंगी। पूरा समय लें।',
          'जब आप तैयार हों और सहमति दे दें, शुरू करने के लिए Start ADHD Test चुनें।',
        ];
      }
      if (lang === 'as') {
        return [
          'এডিএইচডি টেষ্টলৈ স্বাগতম।',
          'এই মূল্যায়ন আৰম্ভ কৰাৰ পূৰ্বে আগবাঢ়িবলৈ বাধ্যতামূলক সন্মতিৰ Mandatory Consent টগল অন কৰক।',
          'মই প্ৰতিটো প্ৰশ্ন আৰু বিকল্পত আপোনাক সহায় কৰিম। সাজু হ\'লে আৰম্ভ কৰিবলৈ Start ADHD Test নিৰ্বাচন কৰক।',
        ];
      }
      return [
        'Welcome to the ADHD Test.',
        'Before beginning this assessment, please switch on the Mandatory Consent toggle below before proceeding.',
        'I will guide you through all questions and options one at a time. Take your time.',
        'When you are ready and have provided consent, select Start ADHD Test to begin.',
      ];
    }

    if (lang === 'hi') {
      return [
        'एडीएचडी टेस्ट में आपका स्वागत है। इस मूल्यांकन को शुरू करने से पहले तीन आवश्यकताएं पूरी करना अनिवार्य है:',
        'पहला, टेस्ट शुरू करने से पहले शुल्क भुगतान पूरा करें। दूसरा, भुगतान के प्रमाण के रूप में सफल भुगतान का स्क्रीनशॉट अपलोड करें। तीसरा, आगे बढ़ने के लिए अनिवार्य सहमति यानी Mandatory Consent के टॉगल को चालू करें।',
        'यह टेस्ट केवल इन तीनों आवश्यकताओं—भुगतान, भुगतान का स्क्रीनशॉट अपलोड, और अनिवार्य सहमति—के पूरा होने के बाद ही शुरू किया जा सकता है।',
        'मैं एक-एक करके सभी प्रश्नों और विकल्पों में आपका मार्गदर्शन करूंगी। पूरा समय लें। जब आप तैयार हों और तीनों चरण पूरे कर लें, शुरू करने के लिए Start ADHD Test चुनें।',
      ];
    }
    if (lang === 'as') {
      return [
        'এডিএইচডি টেষ্টলৈ স্বাগতম। এই মূল্যায়ন আৰম্ভ কৰাৰ পূৰ্বে তিনিটা চৰ্ত পূৰণ কৰাটো বাধ্যতামূলক:',
        'প্ৰথমতে, পৰীক্ষা আৰম্ভ কৰাৰ পূৰ্বে মাচুল পৰিশোধ সম্পূৰ্ণ কৰক। দ্বিতীয়তে, পৰিশোধৰ প্ৰমাণ হিচাপে সফল পৰিশোধৰ স্ক্ৰীণশ্বট আপলোড কৰক। তৃতীয়তে, আগবাঢ়িবলৈ বাধ্যতামূলক সন্মতিৰ Mandatory Consent টগল অন কৰক।',
        'মাচুল পৰিশোধ, স্ক্ৰীণশ্বট আপলোড আৰু বাধ্যতামূলক সন্মতি—এই তিনিওটা সম্পূৰ্ণ কৰাৰ পাছতহে টেষ্ট আৰম্ভ কৰিব পাৰিব।',
        'মই প্ৰতিটো প্ৰশ্ন আৰু বিকল্পত আপোনাক সহায় কৰিম। সাজু হ\'লে আৰম্ভ কৰিবলৈ Start ADHD Test নিৰ্বাচন কৰক।',
      ];
    }
    return [
      'Welcome to the ADHD Test. Before beginning this assessment, please note three mandatory requirements:',
      'First, payment must be completed before starting the test. Second, you must upload a screenshot of your successful payment as proof of payment. Third, you must switch on the Mandatory Consent toggle before proceeding.',
      'The test can only be started after completing all three requirements: payment, payment screenshot upload, and mandatory consent.',
      'I will guide you through all questions and options one at a time. Take your time. When you are ready and have completed all three requirements, select Start ADHD Test to begin.',
    ];
  };

  // Read the Depression Test introduction aloud segment-by-segment so interruptions resume without replaying from start
  const speakIntroduction = async (force = false, startSegmentIndex = 0): Promise<void> => {
    if (!voiceIntroEnabled) return;
    if (!force && userStoppedManuallyRef.current) return;
    if (!force && autoplayBlockedRef.current) return;
    if (!force && isSpeakingIntroRef.current && lastSpokenLangRef.current === lang) {
      return;
    }

    if (force) {
      userStoppedManuallyRef.current = false;
      autoplayBlockedRef.current = false;
      pausedByVisibilityRef.current = false;
    }
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    const segments = getIntroSegments();
    const safeStart = Math.max(0, Math.min(startSegmentIndex, segments.length - 1));
    currentSegmentIndexRef.current = safeStart;

    const token = ++introTokenRef.current;
    VoiceService.cancel(false);
    VoiceService.stopListening();
    VoiceService.initializeAudio();
    isCancelledRef.current = false;
    hasActuallyStartedSpeakingRef.current = false;
    isSpeakingIntroRef.current = true;
    setIsSpeakingIntro(true);
    setVoicePlaybackStatus('playing');
    setAudioPlaybackNotice(null);
    lastSpokenLangRef.current = lang;

    let wasBlocked = false;

    try {
      for (let i = safeStart; i < segments.length; i++) {
        if (introTokenRef.current !== token || isCancelledRef.current || userStoppedManuallyRef.current) {
          return;
        }
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          currentSegmentIndexRef.current = i;
          pausedByVisibilityRef.current = true;
          isSpeakingIntroRef.current = false;
          setIsSpeakingIntro(false);
          setVoicePlaybackStatus('paused');
          return;
        }

        currentSegmentIndexRef.current = i;
        let segmentFailed = false;

        await VoiceService.speak(segments[i], {
          speed: 'normal',
          lang,
          onStart: () => {
            if (introTokenRef.current === token && !isCancelledRef.current) {
              hasActuallyStartedSpeakingRef.current = true;
              autoplayBlockedRef.current = false;
              setAudioPlaybackNotice(null);
              isSpeakingIntroRef.current = true;
              setIsSpeakingIntro(true);
              setVoicePlaybackStatus('playing');
            }
          },
          onEnd: () => {},
          onError: () => {
            segmentFailed = true;
          },
        });

        if (introTokenRef.current !== token || isCancelledRef.current || userStoppedManuallyRef.current) {
          return;
        }

        if (segmentFailed) {
          wasBlocked = true;
          autoplayBlockedRef.current = true;
          hasActuallyStartedSpeakingRef.current = false;
          isSpeakingIntroRef.current = false;
          setIsSpeakingIntro(false);
          setVoicePlaybackStatus('blocked');
          setAudioPlaybackNotice(
            lang === 'hi'
              ? 'आपका मोबाइल ब्राउज़र ऑटो-ऑडियो रोक रहा है। परिचय सुनने के लिए नीचे बटन पर टैप करें।'
              : lang === 'as'
              ? 'আপোনাৰ মোবাইল ব্ৰাউজাৰে অটো-অডিঅ\' ৰখাইছে। পৰিচয় শুনিবলৈ তলৰ বুটামত টেপ কৰক।'
              : 'Your mobile browser blocked automatic audio playback. Tap below to start the voice introduction.'
          );
          return;
        }
      }

      if (introTokenRef.current === token && !isCancelledRef.current && !wasBlocked) {
        currentSegmentIndexRef.current = 0;
        isSpeakingIntroRef.current = false;
        setIsSpeakingIntro(false);
        setVoicePlaybackStatus('ready');
      }
    } catch {
      if (introTokenRef.current === token && !userStoppedManuallyRef.current && !isCancelledRef.current) {
        autoplayBlockedRef.current = true;
        hasActuallyStartedSpeakingRef.current = false;
        isSpeakingIntroRef.current = false;
        setIsSpeakingIntro(false);
        setVoicePlaybackStatus('blocked');
        setAudioPlaybackNotice(
          lang === 'hi'
            ? 'आपका मोबाइल ब्राउज़र ऑटो-ऑडियो रोक रहा है। परिचय सुनने के लिए नीचे बटन पर टैप करें।'
            : 'Your mobile browser blocked automatic audio playback. Tap below to start the voice introduction.'
        );
      }
    }
  };

  const handleNextClick = () => {
    if (isStartingTestRef.current) return;

    // 1. Strict Verified UPI Payment Screenshot Check (Requirement 2)
    if (!hasVerifiedPaymentProof) {
      setScreenshotError(true);
      screenshotSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    // 2. Start Test Button Validation: Prevent navigation if consent toggle is OFF
    if (!consentAgreed) {
      setConsentError(true);
      consentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    isStartingTestRef.current = true;
    setTimeout(() => {
      isStartingTestRef.current = false;
    }, 1000);

    introTokenRef.current++;
    isCancelledRef.current = true;
    pausedByVisibilityRef.current = false;
    isSpeakingIntroRef.current = false;
    VoiceService.cancel(false);
    VoiceService.stopListening();
    try {
      LiveVoiceService.interruptSpeech();
    } catch {}
    setIsSpeakingIntro(false);
    setVoicePlaybackStatus('ready');
    onStartDepressionTest();
  };

  const handleNextClickRef = useRef(handleNextClick);
  handleNextClickRef.current = handleNextClick;

  const handleToggleVoiceIntro = (newVal: boolean) => {
    onToggleVoiceIntro(newVal);
    if (!newVal) {
      stopIntroductionImmediately();
    } else {
      userStoppedManuallyRef.current = false;
      autoplayBlockedRef.current = false;
      pausedByVisibilityRef.current = false;
      isCancelledRef.current = false;
      VoiceService.unlockMobileAudio();
      VoiceService.initializeAudio();
      speakIntroduction(true, 0);
    }
  };

  // 1. Automatically trigger voice introduction ONCE when screen loads or selected language changes
  useEffect(() => {
    userStoppedManuallyRef.current = false;
    autoplayBlockedRef.current = false;
    pausedByVisibilityRef.current = false;
    currentSegmentIndexRef.current = 0;
    isCancelledRef.current = false;
    hasActuallyStartedSpeakingRef.current = false;
    VoiceService.bindGlobalAudioUnlock();
    VoiceService.initializeAudio();
    if (voiceIntroEnabled) {
      const timer = setTimeout(() => {
        if (!userStoppedManuallyRef.current && !isCancelledRef.current && !autoplayBlockedRef.current) {
          speakIntroduction(false, 0);
        }
      }, 120);
      return () => clearTimeout(timer);
    } else {
      setVoicePlaybackStatus('ready');
    }
  }, [lang, voiceIntroEnabled]);

  // 2. Handle incoming calls, notifications, screen lock, and tab switches cleanly WITHOUT replaying from start
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (isSpeakingIntroRef.current || VoiceService.isSpeaking()) {
          pausedByVisibilityRef.current = true;
          const paused = VoiceService.pauseActivePlayback();
          if (!paused) {
            introTokenRef.current++;
            VoiceService.cancel(false);
          }
          isSpeakingIntroRef.current = false;
          setIsSpeakingIntro(false);
          setVoicePlaybackStatus('paused');
        }
      } else if (document.visibilityState === 'visible') {
        if (pausedByVisibilityRef.current && voiceIntroEnabled && !userStoppedManuallyRef.current) {
          pausedByVisibilityRef.current = false;
          setTimeout(async () => {
            if (userStoppedManuallyRef.current || isCancelledRef.current || document.visibilityState !== 'visible') return;
            const resumed = await VoiceService.resumeActivePlayback();
            if (resumed) {
              isSpeakingIntroRef.current = true;
              setIsSpeakingIntro(true);
              setVoicePlaybackStatus('playing');
              setAudioPlaybackNotice(null);
            } else {
              // Continue smoothly from the interrupted segment instead of replaying from sentence 1
              speakIntroduction(true, currentSegmentIndexRef.current);
            }
          }, 350);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [voiceIntroEnabled, lang]);

  // 4. Teardown ONLY on screen unmount (navigating away to test)
  useEffect(() => {
    return () => {
      introTokenRef.current++;
      isCancelledRef.current = true;
      isSpeakingIntroRef.current = false;
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      VoiceService.cancel();
      VoiceService.stopListening();
      try {
        LiveVoiceService.interruptSpeech();
      } catch {}
      setIsSpeakingIntro(false);
    };
  }, []);

  return (
    <div id="depression-intro-container" className="max-w-3xl mx-auto space-y-6">
      {/* Main Test Introduction Card */}
      <div className="bg-white border border-stone-200 rounded-2xl sm:rounded-3xl p-4 sm:p-8 lg:p-10 shadow-xs text-center space-y-5 sm:space-y-6">
        {/* Step Indicator Badge & Top Voice Intro Selector */}
        <div className="flex items-center justify-between flex-wrap gap-2.5">
          <div className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-full bg-purple-50 text-purple-800 text-xs font-bold border border-purple-200">
            <Activity className="w-3.5 h-3.5 text-purple-700 shrink-0" />
            <span>Stage 1 of Assessment Journey</span>
          </div>

          {/* Top Quick Voice Intro ON / OFF Options */}
          <div
            id="depression-top-voice-intro-container"
            className="inline-flex items-center gap-1 p-1 bg-stone-100 border border-stone-200 rounded-full text-xs font-semibold"
          >
            <span className="text-stone-500 pl-2 text-[11px] font-bold">Voice Intro:</span>
            <button
              id="depression-top-voice-intro-on-btn"
              type="button"
              onClick={() => handleToggleVoiceIntro(true)}
              className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                voiceIntroEnabled
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/50'
              }`}
              title="Voice Introduction: ON (Plays automatically in Fast Mode)"
            >
              ON
            </button>
            <button
              id="depression-top-voice-intro-off-btn"
              type="button"
              onClick={() => handleToggleVoiceIntro(false)}
              className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                !voiceIntroEnabled
                  ? 'bg-stone-800 text-white shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/50'
              }`}
              title="Voice Introduction: OFF (Text-only, no speech)"
            >
              OFF
            </button>
          </div>
        </div>

        {/* Screen Title & Subtitle */}
        <div className="space-y-3 pt-1">
          <div className="flex justify-center">
            <ThriveFlourishLogo className="h-10 sm:h-12 w-auto" variant="full" />
          </div>
          <div className="space-y-1">
            <h1 id="depression-intro-title" className="text-2xl sm:text-4xl font-extrabold text-stone-900 tracking-tight">
              ADHD Test
            </h1>
            <p id="depression-intro-subtitle" className="text-sm sm:text-lg font-semibold text-purple-700">
              ADHD Test (SNAP-IV 26-Item Rating Scale)
            </p>
            <p className="text-xs text-stone-400">
              Reference: SNAP-IV 26-Item Teacher and Parent Rating Scale (James M. Swanson, Ph.D., UC Irvine)
            </p>
          </div>
        </div>

        {/* Prominent Language Selection: Hindi (Default) and English */}
        <div
          id="depression-intro-language-selector"
          className="bg-stone-50 border border-stone-200 rounded-2xl p-4 sm:p-5 text-left space-y-3 shadow-2xs"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-stone-800 font-bold text-sm sm:text-base">
              <Languages className="w-4 h-4 text-purple-700" />
              <span>Assessment Language / मूल्यांकन भाषा</span>
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-purple-100/80 text-purple-900 border border-purple-200">
              Voice & Text
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Assessment Language">
            {/* Hindi (Default) */}
            <button
              id="depression-lang-select-hi"
              type="button"
              onClick={() => onLanguageChange?.('hi')}
              aria-checked={lang === 'hi'}
              role="radio"
              className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer active:scale-98 ${
                lang === 'hi'
                  ? 'bg-white border-purple-600 ring-2 ring-purple-500/30 shadow-xs'
                  : 'bg-white/60 border-stone-200 hover:bg-white text-stone-700 hover:border-stone-300'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-base text-stone-900">हिन्दी (Hindi)</span>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-violet-100 text-violet-800 border border-violet-300">
                    Default
                  </span>
                </div>
                <p className="text-xs text-stone-500">सभी प्रश्न व विकल्प हिन्दी में सुने व पढ़े</p>
              </div>
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-all ${
                  lang === 'hi'
                    ? 'border-purple-600 bg-purple-600 text-white'
                    : 'border-stone-300 bg-white'
                }`}
              >
                {lang === 'hi' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </div>
            </button>

            {/* English */}
            <button
              id="depression-lang-select-en"
              type="button"
              onClick={() => onLanguageChange?.('en')}
              aria-checked={lang === 'en'}
              role="radio"
              className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer active:scale-98 ${
                lang === 'en'
                  ? 'bg-white border-purple-600 ring-2 ring-purple-500/30 shadow-xs'
                  : 'bg-white/60 border-stone-200 hover:bg-white text-stone-700 hover:border-stone-300'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-base text-stone-900">English</span>
                </div>
                <p className="text-xs text-stone-500">Listen & read questions and options in English</p>
              </div>
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-all ${
                  lang === 'en'
                    ? 'border-purple-600 bg-purple-600 text-white'
                    : 'border-stone-300 bg-white'
                }`}
              >
                {lang === 'en' && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </div>
            </button>
          </div>
        </div>

        {/* Formal Introduction Text */}
        <div
          id="depression-intro-content"
          className="p-4 sm:p-7 bg-stone-50 rounded-2xl border border-stone-200 text-left space-y-4 text-stone-700 leading-relaxed text-sm sm:text-base"
        >
          {lang === 'hi' ? (
            <>
              <p className="font-bold text-stone-900 text-base sm:text-lg">
                एडीएचडी टेस्ट (ADHD Test) में आपका स्वागत है।
              </p>

              {isPaymentExemptAdmin ? (
                <div className="p-4 rounded-xl bg-purple-50/80 border border-purple-200/90 text-stone-800 space-y-1.5">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-purple-900">
                    टेस्ट शुरू करने से पहले:
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-stone-800">
                    आगे बढ़ने के लिए कृपया नीचे दिए गए <strong>'Mandatory Consent'</strong> टॉगल को ऑन करें।
                  </p>
                </div>
              ) : (
                /* Mandatory 3 Requirements Alert Box */
                <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200/90 text-stone-800 space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                    टेस्ट शुरू करने के लिए 3 अनिवार्य आवश्यकताएं:
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm font-medium text-stone-800">
                    <li><strong>भुगतान:</strong> टेस्ट शुरू करने से पहले शुल्क भुगतान पूरा करना आवश्यक है।</li>
                    <li><strong>स्क्रीनशॉट अपलोड:</strong> सफल भुगतान का स्क्रीनशॉट प्रमाण के रूप में अपलोड करें।</li>
                    <li><strong>अनिवार्य सहमति:</strong> आगे बढ़ने के लिए नीचे दिए गए 'Mandatory Consent' टॉगल को ऑन करें।</li>
                  </ol>
                  <p className="text-xs font-semibold text-amber-900 pt-1">
                    * यह टेस्ट केवल इन तीनों आवश्यकताओं—भुगतान, स्क्रीनशॉट अपलोड, और अनिवार्य सहमति—के पूरा होने के बाद ही शुरू किया जा सकता है।
                  </p>
                </div>
              )}

              <p>
                मैं एक-एक करके प्रश्नों और विकल्पों में आपका मार्गदर्शन करूंगी। कृपया वह उत्तर चुनें जो प्रत्येक कथन को सबसे अच्छी तरह दर्शाता हो।
              </p>
              <p className="font-semibold text-stone-800">
                {isPaymentExemptAdmin
                  ? 'जब आप तैयार हों और सहमति दे दें, शुरू करने के लिए Start ADHD Test चुनें।'
                  : 'जब आप तैयार हों और तीनों आवश्यकताएं पूरी कर लें, शुरू करने के लिए Start ADHD Test चुनें।'}
              </p>
            </>
          ) : (
            <>
              <p className="font-medium text-stone-900">
                Welcome to the ADHD Test.
              </p>

              {isPaymentExemptAdmin ? (
                <div className="p-4 rounded-xl bg-purple-50/80 border border-purple-200/90 text-stone-800 space-y-1.5">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-purple-900">
                    Before Starting the Test:
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-stone-800">
                    Please switch on the <strong>Mandatory Consent</strong> toggle below before proceeding.
                  </p>
                </div>
              ) : (
                /* Mandatory 3 Requirements Alert Box */
                <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200/90 text-stone-800 space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                    Three Mandatory Requirements to Start the Test:
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm font-medium text-stone-800">
                    <li><strong>Payment:</strong> Payment must be completed before starting the test.</li>
                    <li><strong>Payment Screenshot:</strong> Upload a screenshot of your successful payment as proof of payment.</li>
                    <li><strong>Mandatory Consent:</strong> Switch on the Mandatory Consent toggle below before proceeding.</li>
                  </ol>
                  <p className="text-xs font-semibold text-amber-900 pt-1">
                    * The test can strictly only be started after completing all three requirements: payment, payment screenshot upload, and mandatory consent.
                  </p>
                </div>
              )}

              <p>
                I will guide you through the questions and options one at a time. Please choose the answer that best describes each item.
              </p>
              <p className="font-semibold text-stone-800">
                {isPaymentExemptAdmin
                  ? 'When you are ready and have provided consent, select Start ADHD Test to begin.'
                  : 'When you are ready and have completed all three requirements, select Start ADHD Test to begin.'}
              </p>
              {lang === 'as' && (
                <div className="pt-3 mt-3 border-t border-stone-200 text-xs text-stone-600 space-y-2">
                  <p className="font-semibold text-stone-800">অসমীয়া অনুবাদ:</p>
                  <p className="whitespace-pre-line leading-relaxed">{effectiveIntroText}</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Audio Re-read Button + Clear Voice Playback Status Badge */}
        {voiceIntroEnabled ? (
          <div className="flex flex-col items-center justify-center gap-2.5 text-xs">
            {/* Explicit Voice Status Indicator: Playing / Paused / Ready */}
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-stone-100 border border-stone-200 text-xs font-bold text-stone-700">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  voicePlaybackStatus === 'playing'
                    ? 'bg-violet-500 animate-pulse'
                    : voicePlaybackStatus === 'paused' || voicePlaybackStatus === 'blocked'
                    ? 'bg-amber-500'
                    : 'bg-stone-400'
                }`}
              />
              <span>
                Voice Status:{' '}
                {voicePlaybackStatus === 'playing'
                  ? 'Playing'
                  : voicePlaybackStatus === 'paused'
                  ? 'Paused'
                  : voicePlaybackStatus === 'blocked'
                  ? 'Paused (Tap Below)'
                  : 'Ready'}
              </span>
            </div>

            <button
              id="depression-intro-reread-btn"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isSpeakingIntro || isSpeakingIntroRef.current || VoiceService.isSpeaking()) {
                  stopIntroductionImmediately();
                } else {
                  userStoppedManuallyRef.current = false;
                  autoplayBlockedRef.current = false;
                  pausedByVisibilityRef.current = false;
                  isCancelledRef.current = false;
                  VoiceService.unlockMobileAudio();
                  VoiceService.initializeAudio();
                  speakIntroduction(true, voicePlaybackStatus === 'paused' ? currentSegmentIndexRef.current : 0);
                }
              }}
              className={`w-full sm:w-auto min-h-[52px] flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-2xl border text-base sm:text-lg font-bold text-white shadow-md transition-all active:scale-98 cursor-pointer touch-manipulation ${
                isSpeakingIntro
                  ? 'bg-violet-700 hover:bg-violet-800 border-violet-800 shadow-violet-700/25 animate-pulse'
                  : 'bg-violet-600 hover:bg-violet-700 active:bg-violet-800 border-violet-700 shadow-violet-600/20'
              }`}
            >
              {isSpeakingIntro ? (
                <>
                  <VolumeX className="w-5 h-5 text-white shrink-0" />
                  <span>Stop Speaking</span>
                </>
              ) : voicePlaybackStatus === 'paused' ? (
                <>
                  <Volume2 className="w-5 h-5 text-white shrink-0" />
                  <span>Resume Voice Introduction</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-5 h-5 text-white shrink-0" />
                  <span>Hear Introduction Again</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 text-xs text-stone-500 italic py-1">
            <VolumeX className="w-3.5 h-3.5 text-stone-400" />
            <span>Voice introduction is OFF (text-only mode). Switch toggle to ON to hear spoken guidance.</span>
          </div>
        )}

        {/* Prominent Mobile Autoplay Fallback Button (Shown only when mobile browser blocks autoplay) */}
        {audioPlaybackNotice && voicePlaybackStatus === 'blocked' && (
          <div className="w-full p-4 bg-amber-50 border-2 border-amber-400 rounded-2xl text-left space-y-3 shadow-sm animate-in fade-in">
            <div className="flex items-start gap-2.5 text-amber-950 text-xs sm:text-sm font-semibold">
              <Volume2 className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <span className="leading-snug">{audioPlaybackNotice}</span>
            </div>
            <button
              id="depression-audio-notice"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                VoiceService.unlockMobileAudio();
                VoiceService.initializeAudio();
                speakIntroduction(true, currentSegmentIndexRef.current);
              }}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer touch-manipulation"
            >
              <Volume2 className="w-5 h-5 shrink-0" />
              <span>Tap to Start Voice Introduction</span>
            </button>
          </div>
        )}

        {/* Strict UPI Payment Confirmation Screenshot Upload Section (Hidden for authorized payment-exempt admin) */}
        {!isPaymentExemptAdmin && (
          <div
            ref={screenshotSectionRef}
            id="depression-intro-upi-upload-section"
            className={`p-4 sm:p-5 rounded-2xl transition-all duration-200 text-left space-y-3 ${
              screenshotError && !hasVerifiedPaymentProof
                ? 'border-2 border-red-500 bg-red-50/40 shadow-md ring-4 ring-red-500/15'
                : hasVerifiedPaymentProof
                ? 'border-2 border-violet-500/80 bg-violet-50/30 shadow-2xs'
                : 'border border-stone-300 bg-stone-50/90 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-stone-800">
                  UPI Payment Confirmation Screenshot
                </span>
                {hasVerifiedPaymentProof ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-800 bg-violet-100 border border-violet-300 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5 text-violet-600" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 bg-amber-100/80 border border-amber-300 px-2 py-0.5 rounded-full">
                    Required • JPG / PNG Only
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold text-stone-500">
                GPay • PhonePe • Paytm • BHIM • Bank UPI
              </span>
            </div>

            <UpiScreenshotUploader
              verifiedScreenshot={verifiedScreenshot}
              onVerified={(verified) => {
                setScreenshotError(false);
                onScreenshotVerified?.(verified);
              }}
              onRemove={() => {
                onScreenshotRemoved?.();
              }}
              highlighted={screenshotError && !hasVerifiedPaymentProof}
              variant="intro"
              inputId="depression-intro-upi-file-input"
              cardId="depression-intro-upi-upload-card"
            />
          </div>
        )}

        {/* Mandatory Participant Consent Toggle Section */}
        <div
          ref={consentSectionRef}
          id="depression-consent-container"
          className={`p-4 sm:p-5 rounded-2xl transition-all duration-200 text-left ${
            consentError
              ? 'border-2 border-red-600 bg-red-50/70 shadow-md ring-4 ring-red-500/20'
              : consentAgreed
              ? 'border-2 border-violet-500/80 bg-violet-50/40 shadow-2xs'
              : 'border border-stone-300 bg-stone-50/90 shadow-2xs'
          }`}
        >
          <div className="flex items-start gap-3.5 sm:gap-4">
            {/* Toggle Switch */}
            <div className="pt-0.5 shrink-0">
              <button
                type="button"
                id="depression-consent-toggle-btn"
                role="switch"
                aria-checked={consentAgreed}
                onClick={handleToggleConsent}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden focus:ring-2 focus:ring-purple-600 focus:ring-offset-2 touch-manipulation ${
                  consentAgreed ? 'bg-violet-600' : 'bg-stone-300 hover:bg-stone-400'
                }`}
                title={consentAgreed ? 'Consent provided (Click to disable)' : 'Click to enable consent'}
              >
                <span className="sr-only">Toggle mandatory assessment consent</span>
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    consentAgreed ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Statement and Validation */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                <span className="text-xs font-extrabold uppercase tracking-wider text-stone-800">
                  Mandatory Participant Consent
                </span>
                {consentAgreed ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-800 bg-violet-100 border border-violet-300 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5 text-violet-600" />
                    Consent Provided
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 bg-amber-100/80 border border-amber-300 px-2 py-0.5 rounded-full">
                    Required
                  </span>
                )}
              </div>

              {/* Exact Required Consent Statement */}
              <p
                id="depression-consent-statement"
                onClick={handleToggleConsent}
                className="text-xs sm:text-sm font-semibold text-stone-900 leading-relaxed cursor-pointer select-none"
              >
                "I voluntarily agree to participate in this ADHD test and to share my personal data for insight purposes and record keeping."
              </p>

              {/* Validation Error Message Displayed When Missing Consent */}
              {consentError && (
                <div
                  id="depression-consent-error-message"
                  className="mt-3 p-2.5 rounded-xl bg-red-100 border border-red-300 text-red-900 flex items-center gap-2 text-xs sm:text-sm font-bold animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Please provide your consent before starting the assessment.</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Prominent Red Button to Enter the Test */}
        <div className="pt-4 border-t border-stone-200 flex flex-col items-center gap-2">
          <button
            id="depression-intro-next-btn"
            type="button"
            onClick={handleNextClick}
            className="w-full sm:w-auto min-w-[260px] px-8 py-4 rounded-2xl bg-red-600 hover:bg-red-700 active:bg-red-800 active:scale-98 text-white font-bold text-base shadow-lg shadow-red-600/30 hover:shadow-xl hover:shadow-red-600/40 transition-all flex items-center justify-center gap-3 cursor-pointer group"
          >
            <span>Start ADHD Test</span>
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </button>
          <p className="text-xs text-stone-500">
            Click the red button above to enter Question 1 of 26.
            {!isPaymentExemptAdmin && (
              <> <em>(Payment screenshot upload required for test entry)</em></>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
