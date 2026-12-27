import { describe, it, expect } from 'vitest'
import { PREVIEW_LANGS, SUPPORTED_LANGS } from './lib/locale'
import { readFileSync } from 'node:fs'

// What the store shells may ask for and must declare. Each of these was
// once wrong and cost a store review or a learner a detour: a media
// permission Google Play refuses (a photo is chosen in the system photo
// picker, android/.../PhotoChromeClient.java), a camera the WebView could
// not see, exact alarms that sent the learner to a settings screen, a
// release shipped with every class name, an iOS binary without the
// privacy manifest App Store Connect asks for.
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

// The languages a shell declares: every one the app speaks to everyone. A
// language in preview (plan 312, the owner's pick D3) is declared the day
// it leaves it, since the stores print what a shell declares (the App
// Store's Languages line is its CFBundleLocalizations) and would promise
// it to everyone; until then its device opens on the fallback, which is
// what lib/locale.js starts that device in anyway.
const DECLARED = SUPPORTED_LANGS.filter(lang => !PREVIEW_LANGS.includes(lang))
// The resource qualifier Android's runtime reads for a language whose
// legacy code it keeps: Indonesian is `in` there (java.util.Locale), `id`
// everywhere else.
const ANDROID_RES = { id: 'in' }
const manifest = read('android/app/src/main/AndroidManifest.xml')

describe('the Android shell', () => {
  const permissions = [...manifest.matchAll(/<uses-permission\s+android:name="([^"]+)"(?![^>]*tools:node="remove")/g)]
    .map(([, name]) => name)

  it('asks for the network and the notifications, and nothing else', () => {
    expect(permissions.sort()).toEqual([
      'android.permission.INTERNET', 'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.POST_NOTIFICATIONS', 'android.permission.RECORD_AUDIO',
    ])
  })

  it('takes the exact-alarm permission the notifications plugin declares back out', () => {
    expect(manifest).toMatch(/android:name="android\.permission\.SCHEDULE_EXACT_ALARM"\s+tools:node="remove"/)
    const native = read('src/lib/native.js')
    const schedules = native.match(/LocalNotifications\.schedule\(/g).length
    expect(native.match(/isExactNotification: false/g)?.length).toBe(schedules)
  })

  it('chooses a photo in the photo picker and sees the camera app', () => {
    expect(read('android/app/src/main/java/app/tsuji/MainActivity.java'))
      .toContain('setWebChromeClient(new PhotoChromeClient(bridge))')
    expect(read('android/app/src/main/java/app/tsuji/PhotoChromeClient.java')).toMatch(/new PickVisualMedia\(\)/)
    expect(manifest).toMatch(/<queries>[\s\S]*android\.media\.action\.IMAGE_CAPTURE[\s\S]*<\/queries>/)
  })

  it('saves an image to the gallery through MediaStore, which needs no storage permission', () => {
    expect(read('android/app/src/main/java/app/tsuji/MainActivity.java'))
      .toContain('registerPlugin(TsujiSaveImagePlugin.class)')
    const plugin = read('android/app/src/main/java/app/tsuji/TsujiSaveImagePlugin.java')
    expect(plugin).toContain('@CapacitorPlugin(name = "TsujiSaveImage")')
    // Below Android 10 the gallery takes WRITE_EXTERNAL_STORAGE: refused, so the web app shares instead.
    expect(plugin).toMatch(/SDK_INT < Build\.VERSION_CODES\.Q\) \{\s*call\.reject\([^)]*"UNSUPPORTED"\)/)
    expect(read('src/lib/native.js')).toContain("registerPlugin('TsujiSaveImage')")
  })

  it('keeps the session out of backups and its files provider out of shared storage', () => {
    expect(manifest).toContain('android:allowBackup="false"')
    expect(read('android/app/src/main/res/xml/file_paths.xml')).not.toMatch(/<external-path\b/)
  })

  // The widget as the picker lists it, in each language the app speaks.
  it('names its widget in every language the app speaks', () => {
    for (const lang of DECLARED) {
      const strings = read(`android/app/src/main/res/values${lang === 'en' ? '' : `-${ANDROID_RES[lang] ?? lang}`}/strings.xml`)
      expect(strings, lang).toContain('name="widget_label"')
      expect(strings, lang).toContain('name="widget_description"')
    }
  })

  it('shrinks and renames the release code and drops its unused resources', () => {
    const release = read('android/app/build.gradle').match(/buildTypes \{\s*release \{[\s\S]*?\n {8}\}/)[0]
    expect(release).toContain('minifyEnabled true')
    expect(release).toContain('shrinkResources true')
  })
})

describe('the iOS shell', () => {
  const project = read('ios/App/App.xcodeproj/project.pbxproj')

  it.each([
    ['App', ['App/TsujiWidgetPlugin.swift'], ['NSPrivacyAccessedAPICategoryUserDefaults', 'NSPrivacyAccessedAPICategoryFileTimestamp']],
    ['TsujiWidget', ['TsujiWidget/TsujiWidget.swift'], ['NSPrivacyAccessedAPICategoryUserDefaults']],
  ])('%s carries a privacy manifest naming the APIs it calls', (target, sources, categories) => {
    const privacy = read(`ios/App/${target}/PrivacyInfo.xcprivacy`)
    for (const source of sources) {
      if (read(`ios/App/${source}`).includes('UserDefaults')) expect(privacy).toContain('NSPrivacyAccessedAPICategoryUserDefaults')
    }
    for (const category of categories) expect(privacy).toContain(category)
    expect(privacy).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/)
  })

  // Every byte the app encrypts goes through iOS itself: HTTPS in the
  // system WebView, nothing of its own. Said in the plist, App Store
  // Connect stops asking about export compliance on every build (build
  // 1105 was the first it held back for the answer).
  it('says it uses no encryption beyond the system\'s', () => {
    const plist = read('ios/App/App/Info.plist')
    expect(plist).toMatch(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/)
  })

  it('copies each manifest into its own target', () => {
    expect(project.match(/PrivacyInfo\.xcprivacy in Resources \*\/,/g)).toHaveLength(2)
  })

  // 林檎 (plan 321): Sign in with Apple, offered beside Google because
  // guideline 4.8 refuses an iPhone app with Google alone. Each of these
  // missing fails where nobody on Linux can see it: an unsigned build, a
  // plugin JS cannot find, a file Xcode never compiles.
  it('signs in with Apple through its own plugin, entitled and compiled', () => {
    const entitlements = read('ios/App/App/App.entitlements')
    expect(entitlements).toMatch(/<key>com\.apple\.developer\.applesignin<\/key>\s*<array>\s*<string>Default<\/string>/)
    // Never the widget's: it signs nobody in.
    expect(read('ios/App/TsujiWidget/TsujiWidget.entitlements')).not.toContain('applesignin')
    const plugin = read('ios/App/App/TsujiAppleSignInPlugin.swift')
    const jsName = plugin.match(/jsName = "(\w+)"/)[1]
    expect(read('src/lib/native.js')).toContain(`registerPlugin('${jsName}')`)
    expect(read('ios/App/App/TsujiBridgeViewController.swift')).toContain('registerPluginInstance(TsujiAppleSignInPlugin())')
    // In the App target's Sources, the phase TsujiWidgetPlugin.swift is in.
    const appSources = project.match(/\/\* Sources \*\/ = \{[^}]*TsujiWidgetPlugin\.swift in Sources[^}]*\}/)[0]
    expect(appSources).toContain('TsujiAppleSignInPlugin.swift in Sources')
    // The nonce reaches Apple hashed, and the email is all that is asked.
    expect(plugin).toContain('request.nonce = TsujiAppleSignInPlugin.sha256(nonce)')
    expect(plugin).toContain('request.requestedScopes = [.email]')
  })

  // The WebView's navigator.language follows the languages the shell
  // declares, so a language the app speaks but the shell does not reaches
  // the web app as the fallback: a Spanish iPhone opened in French until
  // plan 302's review. Each language is declared, bundled and asked in.
  it('speaks every language the web app does, and falls back as it does', () => {
    const plist = read('ios/App/App/Info.plist')
    const declared = [...plist.match(/<key>CFBundleLocalizations<\/key>\s*<array>([\s\S]*?)<\/array>/)[1]
      .matchAll(/<string>(\w+)<\/string>/g)].map(m => m[1])
    expect([...declared].sort()).toEqual([...DECLARED].sort())
    expect(plist).toMatch(/<key>CFBundleDevelopmentRegion<\/key>\s*<string>en<\/string>/)
    for (const lang of DECLARED) {
      const strings = read(`ios/App/App/${lang}.lproj/InfoPlist.strings`)
      expect(strings, lang).toContain('"NSCameraUsageDescription"')
      expect(strings, lang).toContain('"NSPhotoLibraryUsageDescription"')
      // The speaking exercises' microphone (plan 366): without it iOS
      // ends the app the moment a page asks.
      expect(strings, lang).toContain('"NSMicrophoneUsageDescription"')
      expect(project, lang).toContain(`path = ${lang}.lproj/InfoPlist.strings;`)
      expect(project.match(/knownRegions = \(([\s\S]*?)\);/)[1], lang).toMatch(new RegExp(`\\b${lang},`))
    }
  })
})
