import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        MoodometroViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Mantém a tela de abertura (cor e rosto) atrás da página até ela carregar; sem isto pisca em branco.
final class MoodometroViewController: CAPBridgeViewController {
    private var loading: NSKeyValueObservation?

    override func capacitorDidLoad() {
        guard let webView else { return }
        let color = UIColor(named: "SplashFundo")
        webView.backgroundColor = color
        webView.scrollView.backgroundColor = .clear

        let face = UIImageView(image: UIImage(named: "Splash"))
        face.contentMode = .center
        face.frame = webView.bounds
        face.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.insertSubview(face, at: 0)

        loading = webView.observe(\.isLoading, options: [.old, .new]) { [weak self] webView, change in
            guard change.oldValue == true, change.newValue == false else { return }
            webView.scrollView.backgroundColor = color
            face.removeFromSuperview()
            self?.loading = nil
        }
    }
}
