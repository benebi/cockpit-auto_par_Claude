import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = CAPBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        // Application lancée par un raccourci de l'icône (appui long).
        if let raccourci = connectionOptions.shortcutItem { _ = ouvrirRaccourci(raccourci) }
    }

    // Raccourci de l'icône, application déjà lancée.
    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(ouvrirRaccourci(shortcutItem))
    }

    /// Raccourcis déclarés dans Info.plist (UIApplicationShortcutItems) : remis à la page comme une adresse
    /// fr.cockpitauto.app://raccourci/<écran> (événement appUrlOpen), que la page ne suit que vers un écran connu.
    private func ouvrirRaccourci(_ raccourci: UIApplicationShortcutItem) -> Bool {
        let prefixe = "fr.cockpitauto.app.raccourci."
        guard raccourci.type.hasPrefix(prefixe),
              let adresse = URL(string: "fr.cockpitauto.app://raccourci/" + raccourci.type.dropFirst(prefixe.count)) else { return false }
        return ApplicationDelegateProxy.shared.application(UIApplication.shared, open: adresse, options: [:])
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
