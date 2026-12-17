import Capacitor
import SpotifyiOS

/// Login pelo app do Spotify instalado. A biblioteca troca o código sozinha (PKCE); a página recebe só o token
/// de agora (src/app/core/spotify), e nada dele fica guardado aqui.
@objc(SpotifyAppPlugin)
final class SpotifyAppPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "SpotifyAppPlugin"
    let jsName = "SpotifyApp"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "login", returnType: CAPPluginReturnPromise),
    ]
    private var manager: SPTSessionManager?
    private var call: CAPPluginCall?
    private var answered = false

    override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(opened), name: .capacitorOpenURL, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(returned), name: UIApplication.willEnterForegroundNotification, object: nil)
    }

    @objc func login(_ call: CAPPluginCall) {
        guard let id = call.getString("clientId"), let scope = call.getString("scope"),
              let back = call.getString("redirectUri").flatMap(URL.init(string:)) else { return call.reject("Faltou dado") }
        DispatchQueue.main.async { [self] in
            // Sobrou uma tentativa sem resposta.
            finish(["result": "cancelou"])
            let manager = SPTSessionManager(configuration: SPTConfiguration(clientID: id, redirectURL: back), delegate: self)
            guard manager.isSpotifyAppInstalled else { return call.resolve(["result": "navegador"]) }
            self.manager = manager
            self.call = call
            answered = false
            manager.initiateSession(withRawScope: scope, options: .clientOnly, campaign: nil)
        }
    }

    @objc private func opened(_ note: Notification) {
        guard let manager, let url = (note.object as? [String: Any])?["url"] as? URL else { return }
        answered = true
        // Recusar é escolha da pessoa, e não defeito: não abre o navegador depois.
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
        if items?.contains(where: { $0.name == "error" && $0.value == "access_denied" }) == true {
            return finish(["result": "cancelou"])
        }
        _ = manager.application(UIApplication.shared, open: url, options: [:])
    }

    /// Voltou do Spotify por conta própria, sem decidir. O endereço da resposta chega logo depois deste aviso.
    @objc private func returned() {
        guard let waiting = manager else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [self] in
            if waiting === manager, !answered { finish(["result": "cancelou"]) }
        }
    }

    private func finish(_ data: PluginCallResultData) {
        call?.resolve(data)
        call = nil
        manager = nil
    }
}

extension SpotifyAppPlugin: SPTSessionManagerDelegate {
    func sessionManager(manager: SPTSessionManager, didInitiate session: SPTSession) {
        let token = session.accessToken
        DispatchQueue.main.async { if manager === self.manager { self.finish(["result": "token", "token": token]) } }
    }

    func sessionManager(manager: SPTSessionManager, didFailWith error: Error) {
        DispatchQueue.main.async { if manager === self.manager { self.finish(["result": "navegador"]) } }
    }
}
