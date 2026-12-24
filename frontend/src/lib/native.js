// ── 車両 — the Capacitor bridge (plan 076) ─────────────────────
// Everything the native shells can do that a browser cannot, behind
// one module that ONLY the shells ever load: lib/platform.js imports
// it dynamically after isNative() says yes, so the web bundle carries
// none of it and a web test never touches a plugin. Each function is a
// thin, forgiving call -- a plugin that is missing or refuses (an old
// OS, a denied permission) degrades to the web behaviour, never to a
// crash. The web halves of the same seams live in lib/platform.js.
import { registerPlugin } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Share } from '@capacitor/share'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'
import { nativePlatform, openPath } from './platform'
import { DEPART_ACTION, LEGACY_NUDGE_ID, NUDGE_IDS, TRAIN_ACTIONS } from './ahead'
import { AGENDA_IDS } from './agenda'
import { OPENABLE_PATHS } from '../domain/agenda'
import { chromeColor } from '../domain/skin'

// 発車案内 — the shells' own plugin (plan 156): it hands the widget its
// figures (android/.../TsujiWidgetPlugin.java, ios/App/App/
// TsujiWidgetPlugin.swift) and asks the OS to redraw it.
const TsujiWidget = registerPlugin('TsujiWidget')

// --bg-panel / --bg-main per theme, for the system bars (stores/theme.js
// carries the same pair for the web's theme-color meta).
const BAR_COLOR = { dark: '#100e13', light: '#f6f1e4' }
// ... and Dream lake's (plan 360), its chrome's own ground.
const barColor = (theme, skin) => (skin === 'dream' ? chromeColor(skin, theme) : BAR_COLOR[theme] ?? BAR_COLOR.dark)

/** The splash stays up until the app has painted its own wait
 *  (screens/AppLoading.jsx): one wait, not two. */
export async function hideSplash() {
  try { await SplashScreen.hide() } catch { /* already hidden */ }
}

/** The status bar follows <html data-theme>: light glyphs on sumi, dark
 *  on paper. The background colour is Android's alone; iOS ignores it. */
export async function setStatusBarTheme(theme, skin = null) {
  try {
    await StatusBar.setStyle({ style: theme === 'light' ? Style.Light : Style.Dark })
    await StatusBar.setBackgroundColor({ color: barColor(theme, skin) })
  } catch { /* not every platform has a bar to paint */ }
}

/** An outside page (the privacy policy, a YouTube link) opens in the
 *  system's in-app browser, never inside the WebView the app lives in. */
export async function openExternal(url) {
  await Browser.open({ url })
}

// ── 改札 — the OAuth round trip, outside the WebView ─────────────
// The WebView's origin IS the bundle, so a page that navigates to
// Google can never come home. The authorization page opens in the
// system browser instead — a real browser, with the learner's own
// Google session and its own address bar, which is also the only place
// Google is willing to be signed into — and the answer comes back as a
// deep link on the app's scheme (lib/oauth.js's NATIVE_REDIRECT,
// registered in AndroidManifest.xml and Info.plist).
//
// `scheme` is passed in rather than imported so this module and
// lib/oauth.js do not have to import each other; oauth owns the one
// copy of the redirect the manifests are written against.
//
// Resolves with the callback URL, or null if the learner closed the
// browser instead of finishing. Both listeners are always removed:
// leaving an appUrlOpen handler behind would have the NEXT sign-in
// resolved by the previous attempt's promise.
export function openAuthTab(url, scheme) {
  return new Promise((resolve) => {
    let settled = false
    const handles = []
    const finish = (value) => {
      if (settled) return
      settled = true
      for (const h of handles) h.then(l => l.remove()).catch(() => {})
      resolve(value)
    }

    handles.push(App.addListener('appUrlOpen', ({ url: back }) => {
      if (!back?.startsWith(scheme)) return
      // The browser stays open over the app until it is told to go.
      Browser.close().catch(() => {})
      finish(back)
    }))
    // Dismissing the browser is an answer too — "no" — and without
    // this the caller would wait on a promise nothing can settle.
    handles.push(Browser.addListener('browserFinished', () => finish(null)))

    Browser.open({ url }).catch(() => finish(null))
  })
}

// ── 林檎 — Sign in with Apple, on the iPhone's own sheet (plan 321) ──
// No browser and no redirect: the system draws the sheet over the app
// and answers in-process (ios/App/App/TsujiAppleSignInPlugin.swift).
// `nonce` is sent raw; the plugin hands Apple its SHA-256, and Supabase
// checks the token's against the same raw value (lib/oauth.js).
const TsujiAppleSignIn = registerPlugin('TsujiAppleSignIn')

/** Resolves { identityToken, authorizationCode }, or null when the
 *  learner closed the sheet. Anything else throws. */
export async function signInWithApple(nonce) {
  try {
    const answer = await TsujiAppleSignIn.authorize({ nonce })
    if (!answer?.identityToken) throw new Error('apple: no identity token')
    return answer
  } catch (err) {
    if (err?.code === 'CANCELLED') return null
    throw err
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.readAsDataURL(blob)
  })
}

/** A file the web would download (a deck's CSV, the progress export) is
 *  written to the app's cache and handed to the share sheet -- the
 *  WebView has no downloads folder of its own. */
export async function saveBlob(blob, filename) {
  const data = await blobToBase64(blob)
  const { uri } = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache })
  await Share.share({ title: filename, url: uri })
}

// 保存 — the shells' gallery (android/.../TsujiSaveImagePlugin.java).
const TsujiSaveImage = registerPlugin('TsujiSaveImage')

/** An image the learner keeps (the recap, a ticket). The WebView has
 *  neither navigator.share for a file nor a downloads folder, so the
 *  web's anchor did nothing there and the screen said "Image saved."
 *  over nothing. On Android it is written straight into the gallery
 *  (Pictures/Tsuji): 'downloaded'. Where the shell cannot (iOS, which
 *  has no such plugin, and Android 9 and lower, which would need a
 *  storage permission) it is written to the cache and handed to the
 *  share sheet as a file, whose Save Image keeps it: 'shared'. */
export async function shareImage(blob, filename, text) {
  const data = await blobToBase64(blob)
  if (nativePlatform() === 'android') {
    try {
      await TsujiSaveImage.save({ data, name: filename })
      return 'downloaded'
    } catch (e) {
      if (e?.code !== 'UNSUPPORTED' && e?.code !== 'UNIMPLEMENTED') throw e
      // An older Android, or a shell built before the plugin: the sheet.
    }
  }
  const { uri } = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache })
  try {
    await Share.share({ files: [uri], ...(text ? { text } : {}) })
    return 'shared'
  } catch (e) {
    // Both shells reject a dismissed sheet with "Share canceled".
    if (/cancel/i.test(String(e?.message ?? e))) return 'cancelled'
    throw e
  }
}

/** The OS's own prompt, once, from the boarding's Allow. */
export async function requestNudgePermission() {
  try {
    const { display } = await LocalNotifications.requestPermissions()
    return display === 'granted'
  } catch {
    return false
  }
}

/** 'granted', 'denied' or 'prompt' (not asked yet). */
export async function nudgePermission() {
  try {
    const { display } = await LocalNotifications.checkPermissions()
    return display === 'granted' || display === 'denied' ? display : 'prompt'
  } catch {
    return 'denied'
  }
}

/** Every reminder this app has ever scheduled, the repeating one of
 *  plan 076 included, cancelled. */
async function cancelNudges() {
  try {
    await LocalNotifications.cancel({
      notifications: [LEGACY_NUDGE_ID, ...NUDGE_IDS].map(id => ({ id })),
    })
  } catch { /* nothing scheduled */ }
}

// ── The reminders' channel (Android 8 and up, plan 215) ──────────
// Android files every notification under a channel, and the app's
// notification settings list the channels by name: the plugin's own is
// called "Default", in English whatever the learner speaks. Both kinds
// of reminder -- the day's train and the agenda -- go on one channel of
// the app's own instead, named in the interface's language
// (t.nudgeChannel, handed down by NativeBridge). Creating a channel that
// already exists only renames it, and keeps whatever the learner set on
// it. (The plugin still creates its "Default" on every launch; nothing
// is posted to it any more.) iOS has no channels: there none is asked
// for and none is named.
const CHANNEL_ID = 'reminders'

/** The channel field the reminders carry: { channelId } once the
 *  channel exists, else nothing (the plugin's default channel). */
async function remindersChannel(name) {
  if (!name || nativePlatform() !== 'android') return {}
  try {
    // 3 is IMPORTANCE_DEFAULT, the importance of the channel it replaces.
    await LocalNotifications.createChannel({ id: CHANNEL_ID, name, importance: 3 })
    return { channelId: CHANNEL_ID }
  } catch {
    return {}
  }
}

// ── Depart, on the day's train (plan 293) ──────────────────────
// The train's notification carries the gate's own action: Depart opens
// the run, where a tap on the notification opens the gate. Registered
// in the learner's language each time the train is planned -- the type
// registered again replaces the last, so a change of language renames
// it. The reminder's look is otherwise the system's: the icon is the
// mark (res/drawable/ic_stat_tsuji.xml, capacitor.config.json's
// smallIcon) in the gate's gold.
async function trainActions(depart) {
  if (!depart) return {}
  try {
    await LocalNotifications.registerActionTypes({
      types: [{ id: TRAIN_ACTIONS, actions: [{ id: DEPART_ACTION, title: depart, foreground: true }] }],
    })
    return { actionTypeId: TRAIN_ACTIONS }
  } catch {
    return {}
  }
}

/** The day's notifications (lib/ahead.js), replacing whatever was
 *  scheduled; nothing when the OS has not allowed them. Android lists
 *  the lanes in the expanded notification (its inbox style), the
 *  minutes in its header where the body was; iOS has them in the body
 *  already. `channel` is the reminders' channel's name, `depart` the
 *  train's action's. */
export async function scheduleNudges(nudges, channel, depart) {
  await cancelNudges()
  if (!nudges.length) return []
  const { display } = await LocalNotifications.checkPermissions()
  if (display !== 'granted') return []
  const onChannel = await remindersChannel(channel)
  const withDepart = await trainActions(depart)
  const android = nativePlatform() === 'android'
  await LocalNotifications.schedule({
    notifications: nudges.map(n => ({
      id: n.id,
      title: n.title,
      body: n.body,
      ...(n.lines.length ? { inboxList: n.lines, ...(android ? { summaryText: n.summary } : {}) } : {}),
      ...(n.actionType === TRAIN_ACTIONS ? withDepart : {}),
      ...onChannel,
      schedule: { at: n.at, allowWhileIdle: true },
      // Inexact. The plugin's default is an exact alarm, and where Android
      // has not granted one (it grants none to a new install from Android
      // 14) it opened the "Alarms & reminders" settings at every schedule.
      // A reminder a few minutes late is no harm, and Google Play keeps
      // exact alarms for alarm clocks: the manifest drops the permission.
      isExactNotification: false,
      extra: n.extra,
    })),
  })
  return nudges
}

/** 時間割 (plan 181): the agenda's notifications (lib/agenda.js),
 *  replacing the agenda's own and leaving the day's train alone; nothing
 *  when the OS has not allowed them. `channel` as scheduleNudges's. */
export async function scheduleAgenda(items, channel) {
  try {
    await LocalNotifications.cancel({ notifications: AGENDA_IDS.map(id => ({ id })) })
  } catch { /* nothing scheduled */ }
  if (!items.length) return []
  const { display } = await LocalNotifications.checkPermissions()
  if (display !== 'granted') return []
  const onChannel = await remindersChannel(channel)
  await LocalNotifications.schedule({
    notifications: items.map(n => ({
      id: n.id,
      title: n.title,
      body: n.body,
      ...onChannel,
      schedule: { at: n.at, allowWhileIdle: true },
      isExactNotification: false,   // as scheduleNudges's
      extra: n.extra,
    })),
  })
  return items
}

/** The widget's figures, and the OS asked to redraw it. A shell built
 *  before the widget has no plugin to answer: the call fails quietly. */
export async function updateWidget(payload) {
  try {
    // null is a signed-out device: the widget empties.
    await TsujiWidget.update({ data: payload ? JSON.stringify(payload) : '' })
  } catch { /* no widget in this build */ }
}

// The link the app was started with is read once a run, whoever binds.
// getLaunchUrl answers with it for the life of the process (Android
// keeps the starting intent's data, iOS the last link opened), so a
// second read took the learner back through the door they came in by:
// boarded from the widget's Depart, every way out of the run boarded
// it again.
let launchRead = false
// The last link taken, across binds: a cold start can bring the same
// link both ways, and a bind can be made again between the two.
let last = null

/** A tap on a nudge, and a link from the widget -- while the app runs,
 *  or the one it was started with. The same link can arrive both ways
 *  on a cold start; it is taken once, and the start's link once a run. */
export function onOpenings(handler) {
  const take = (to, via, key) => {
    const now = Date.now()
    if (last && last.key === key && now - last.at < 3000) return
    last = { key, at: now }
    handler({ to, via })
  }
  const pending = [
    LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
      // Depart boards the day's run, as the gate's does (plan 293).
      if (actionId === DEPART_ACTION) {
        take('/today/run', 'depart', `n${notification?.id}`)
        return
      }
      const to = notification?.extra?.to
      // The day's train opens the gate; an agenda block opens its subject.
      if (OPENABLE_PATHS.has(to)) take(to, 'notification', `n${notification.id}`)
    }),
    App.addListener('appUrlOpen', ({ url }) => {
      const to = openPath(url)
      if (to) take(to, 'widget', url)
    }),
  ]
  if (!launchRead) {
    launchRead = true
    App.getLaunchUrl()
      .then(launch => {
        const to = openPath(launch?.url)
        if (to) take(to, 'widget', launch.url)
      })
      .catch(() => {})
  }
  return () => { for (const p of pending) p.then(h => h.remove()).catch(() => {}) }
}

/** The app back in front. */
export function onResume(handler) {
  const pending = App.addListener('appStateChange', ({ isActive }) => { if (isActive) handler() })
  return () => { pending.then(h => h.remove()).catch(() => {}) }
}

/** Android's back button. The handler receives { canGoBack }; the
 *  returned function removes the listener. */
export function onBackButton(handler) {
  const pending = App.addListener('backButton', handler)
  return () => { pending.then(h => h.remove()).catch(() => {}) }
}

export async function exitApp() {
  try { await App.exitApp() } catch { /* iOS has no exit; the button does not exist there */ }
}

/** Boot-time wiring: the status bar follows the theme from the first
 *  paint and on every flip (index.html resolves data-theme before React
 *  runs; stores/theme.js rewrites it on a choice or an OS change). */
export function initNative() {
  const root = document.documentElement
  const paint = () => setStatusBarTheme(root.getAttribute('data-theme'), root.getAttribute('data-skin'))
  paint()
  const observer = new MutationObserver(paint)
  observer.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] })
}
