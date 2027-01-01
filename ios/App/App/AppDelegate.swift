import UIKit
import Capacitor
import EventKit
import EventKitUI

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    // Hand the push token (or the failure) to the Push Notifications plugin.
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

}

/// The main window. iOS 27 kills an app at launch unless it uses the scene
/// life cycle (Info.plist, UIApplicationSceneManifest); UIKit builds the window
/// from Main.storyboard. Links now arrive here, not in AppDelegate, so they're
/// handed to the same Capacitor proxy: @capacitor/app's appUrlOpen and
/// getLaunchUrl (the sign-in callback, NativeAuthBridge) keep working.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        // A link or activity that started the app.
        open(connectionOptions.urlContexts)
        connectionOptions.userActivities.forEach(resume)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        open(URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        resume(userActivity)
    }

    private func open(_ contexts: Set<UIOpenURLContext>) {
        for context in contexts {
            var options: [UIApplication.OpenURLOptionsKey: Any] = [.openInPlace: context.options.openInPlace]
            if let source = context.options.sourceApplication { options[.sourceApplication] = source }
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: context.url, options: options)
        }
    }

    private func resume(_ userActivity: NSUserActivity) {
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
    }
}

/// The web view's screen (Main.storyboard), with the app's own plugin added.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(VolSocDevicePlugin())
    }
}

/// The parts of the phone the web view can't reach by itself. Called from
/// src/lib/native.ts; the Android twin is VolSocDevicePlugin.java. Kept in this
/// file so the Xcode project needs no new one.
@objc(VolSocDevicePlugin)
class VolSocDevicePlugin: CAPPlugin, CAPBridgedPlugin, EKEventEditViewDelegate {
    let identifier = "VolSocDevicePlugin"
    let jsName = "VolSocDevice"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "addEvent", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearExports", returnType: CAPPluginReturnPromise)
    ]
    private let store = EKEventStore()
    private var exportsFolder: URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("exports", isDirectory: true)
    }

    /// Shows the system's "New Event" sheet, filled in; the person saves it or not.
    @objc func addEvent(_ call: CAPPluginCall) {
        guard let start = call.getDouble("start"), let end = call.getDouble("end") else {
            call.reject("start and end are needed")
            return
        }
        let allDay = call.getBool("allDay") ?? false
        let show = {
            let event = EKEvent(eventStore: self.store)
            event.title = call.getString("title")
            event.location = call.getString("location")
            event.notes = call.getString("notes")
            event.isAllDay = allDay
            if allDay {
                // Sent as UTC midnights, the second being the day after; EventKit wants local days, the last one itself.
                event.startDate = Self.localDay(start)
                event.endDate = Self.localDay(end - 86_400_000)
            } else {
                event.startDate = Date(timeIntervalSince1970: start / 1000)
                event.endDate = Date(timeIntervalSince1970: end / 1000)
            }
            let editor = EKEventEditViewController()
            editor.eventStore = self.store
            editor.event = event
            editor.editViewDelegate = self
            self.bridge?.viewController?.present(editor, animated: true)
            call.resolve()
        }
        // From iOS 17 the sheet runs outside the app and needs no permission.
        if #available(iOS 17.0, *) {
            DispatchQueue.main.async(execute: show)
        } else {
            store.requestAccess(to: .event) { granted, _ in
                DispatchQueue.main.async {
                    if granted { show() } else { call.reject("Calendar access was refused") }
                }
            }
        }
    }

    func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) {
        controller.dismiss(animated: true)
    }

    private static func localDay(_ utcMillis: Double) -> Date {
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(identifier: "UTC")!
        let day = utc.dateComponents([.year, .month, .day], from: Date(timeIntervalSince1970: utcMillis / 1000))
        return Calendar(identifier: .gregorian).date(from: day) ?? Date(timeIntervalSince1970: utcMillis / 1000)
    }

    /// Writes the text to a temporary file and opens the share sheet on it.
    @objc func shareFile(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), let text = call.getString("text") else {
            call.reject("name and text are needed")
            return
        }
        let folder = exportsFolder
        // The name only: nothing outside the folder.
        let file = folder.appendingPathComponent((name as NSString).lastPathComponent)
        do {
            try? FileManager.default.removeItem(at: folder)
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try text.write(to: file, atomically: true, encoding: .utf8)
        } catch {
            call.reject("Couldn't write the file")
            return
        }
        DispatchQueue.main.async {
            guard let host = self.bridge?.viewController else {
                call.reject("No screen to share from")
                return
            }
            let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            // An iPad shows it as a popover, which needs somewhere to point.
            sheet.popoverPresentationController?.sourceView = host.view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: host.view.bounds.midX, y: host.view.bounds.midY, width: 0, height: 0)
            sheet.popoverPresentationController?.permittedArrowDirections = []
            host.present(sheet, animated: true)
            call.resolve()
        }
    }

    /// Exports hold personal data, so they're removed at the next start.
    @objc func clearExports(_ call: CAPPluginCall) {
        try? FileManager.default.removeItem(at: exportsFolder)
        call.resolve()
    }
}
