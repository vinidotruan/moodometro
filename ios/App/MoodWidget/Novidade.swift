import Foundation

/// "Tem novidade" sem abrir o app: de tempos em tempos olha a hora do último toque no sininho (Bell, em backend/types.ts).
/// Só a hora vem da internet; o que o par mandou continua chegando só pelo app. Nada daqui vai pro log.
enum Novidade {
    /// O iPhone trata como pedido e espera mais se o widget aparece pouco.
    static let every: TimeInterval = 60 * 60
    /// Os widgets dividem a mesma busca.
    private static let shared: TimeInterval = 10 * 60

    private struct Answer: Decodable {
        struct Fields: Decodable { var at: Stamp }
        struct Stamp: Decodable { var timestampValue: String }
        var fields: Fields
    }

    static func check() async {
        guard let url = WidgetStore.read().sininho?.url, let address = URL(string: url) else { return }
        if let last = WidgetStore.checked, abs(last.timeIntervalSinceNow) < shared { return }
        let settings = URLSessionConfiguration.ephemeral
        settings.timeoutIntervalForResource = 10
        let session = URLSession(configuration: settings)
        defer { session.finishTasksAndInvalidate() }
        // Sem internet não conta como olhado: fica pra próxima vez.
        guard let (body, response) = try? await session.data(from: address), let code = (response as? HTTPURLResponse)?.statusCode else { return }
        // 404: ninguém tocou ainda.
        guard code == 200 || code == 404 else { return }
        WidgetStore.ring(url, at: code == 200 ? (try? JSONDecoder().decode(Answer.self, from: body))?.fields.at.timestampValue : nil)
    }
}
