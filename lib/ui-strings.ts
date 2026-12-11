// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, player controls, states and errors,
// and the header's and footer's chrome. Keys stay stable; a page passes
// uiStringsFor(language) to a client tool as props, and a client component
// never imports lib/site-config.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Header and footer
  skipToContent: "Skip to content",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  freePlanNote: "Free plan, hosted by ShipSite",
  planRefundNote: "Cancel any time by writing to us. A charge made in error, duplicated, or for a paid feature that never worked is refunded. A plan you simply stopped using is not.",
  planResultsWeek: "Real results in the last 7 days: {n}.",

  // Tool: choosing a song
  toolZoneTitle: "Choose a song or drop it here",
  toolZoneHint: "MP3, WAV, M4A or Ogg. The file stays on your device.",
  toolChooseFile: "Choose file",
  toolReplaceFile: "Replace",
  toolChoose: "Choose a song",
  toolMonoWarning: "This file is mono, so there is nothing to subtract: the Reduced vocal stem is silence and the Center mix only converts your song. Use a stereo song to turn down a lead vocal.",
  toolPrimaryNotReady: "Choose a song first",
  toolPrimaryRun: "Reduce the vocals",
  toolPrimaryAgain: "Start again",

  // Tool: working
  toolStageReading: "Reading your song",
  toolStageReducing: "Turning down the vocal",
  toolStageWriting: "Writing the two WAV files",
  toolPercent: "{percent}%",

  // Contact form
  contactName: "Your name",
  contactEmail: "Email for the reply",
  contactMessage: "Your message",
  contactSend: "Send the message",
  contactSending: "Sending…",
  contactSent: "Your message is stored. You will get a reply at the address you gave.",
  contactRateLimited: "Too many messages in a short time. Please wait a minute and send again.",
  contactFailed: "The message could not be sent. Check your connection and try again.",
  toolRunsHint:
    "Runs in your browser. Nothing is uploaded, and free results are not counted against a monthly allowance.",
  toolCancel: "Cancel",
  toolWholeJob: "Whole job",
  channelsOne: "1 channel",
  channelsTwo: "2 channels",
  // Pricing
  pricePerMonth: "/mo",
  priceRecommended: "Recommended",

  // Tool: error
  toolErrorNotAudio: "This file is not audio, so there is nothing to reduce.",
  toolErrorEmpty: "This file holds no audio that a browser can read.",
  toolErrorDecode: "Your browser could not read this file.",
  toolChooseAnother: "Choose another file",

  // Tool: result
  stemOriginal: "Original",
  stemReduced: "Reduced vocal",
  stemCenter: "Center mix",
  stemOriginalHint: "As you gave it",
  stemReducedHint: "The song with the centered vocal turned down",
  stemReducedMonoHint: "Silence: a mono file has no difference between its channels to keep",
  toolNoDownload: "No download",
  toolOneChannel: "1 channel",
  toolTwoChannels: "2 channels",
  planComingSoon: "Coming soon",
  stemCenterHint: "What was taken out: mostly the lead vocal",
  play: "Play",
  pause: "Pause",
  seek: "Seek",
  download: "Download WAV",
  toolDoneNote: "Both files are WAV, as long as your song, and stay on your device.",

  // Example
  exampleLink: "Hear the example",
  exampleLoading: "Loading the example song",
  exampleTitle: "Goodbye To Spring",
  exampleBy: "\"Goodbye to Spring\" by Josh Woodward, CC BY 4.0",
  exampleCreditHref: "https://www.joshwoodward.com/song/GoodbyeToSpring/",
  exampleNote: "A stereo demo by Josh Woodward (CC BY 4.0): hear the lead vocal drop and what the tool took out.",

  // Practice tools (paid plans)
  toolPracticeTitle: "Practice tools",
  toolPracticeHint: "On the paid plans: loop a section and slow the song down while keeping the pitch.",
  toolLoop: "Loop",
  toolLoopOn: "Loop on",
  toolLoopOff: "Loop off",
  toolSpeed: "Speed",
  toolSpeedNormal: "Normal speed",
  toolSpeedValue: "{value}×",
  toolLoopHelp: "While it plays, drag on the waveform to set the looped part.",

  // Upgrade offer at the result
  offerPracticeTitle: "Loop and slow down to learn a hard part",
  offerPracticeBullet1: "Loop a section while you practice",
  offerPracticeBullet2: "Pitch-preserving playback from 0.5× to 1.5×",
  offerPracticeBullet3: "Practice tools for 60 files a month",
  offerPracticeButton: "Upgrade to Practice",
  offerPracticeTerms: "$3.99 a month. Cancel anytime from your account; refunds within 7 days.",
  offerPracticeWorkaround: "Free keeps play and download for both files.",

  // Menu
  menuLabel: "Site menu",
  footerTagline: "Reduce the vocals in a stereo song, free, in your browser.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;
/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
