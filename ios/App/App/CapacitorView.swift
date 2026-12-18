import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        MoodometroViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Mantém o rosto da tela de abertura na frente da página até ela desenhar o dela; sem isto pisca.
final class MoodometroViewController: CAPBridgeViewController {
    private var loading: NSKeyValueObservation?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(DeviceKeysPlugin())
        bridge?.registerPluginInstance(MoodWidgetPlugin())
        bridge?.registerPluginInstance(SpotifyAppPlugin())

        guard let webView else { return }
        let color = UIColor(named: "SplashFundo")
        webView.backgroundColor = color
        webView.scrollView.backgroundColor = color

        // Na frente, e não atrás: a página pinta o fundo alguns quadros antes do rosto, e tampava este.
        let face = UIImageView(image: UIImage(named: "Splash"))
        face.contentMode = .center
        face.frame = webView.bounds
        face.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.addSubview(face)

        loading = webView.observe(\.isLoading, options: [.old, .new]) { [weak self] webView, change in
            guard change.oldValue == true, change.newValue == false else { return }
            self?.loading = nil
            // Carregada não quer dizer desenhada: espera a página passar por dois quadros.
            let painted = "await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))"
            webView.callAsyncJavaScript(painted, in: nil, in: .page) { _ in face.removeFromSuperview() }
        }
    }
}
