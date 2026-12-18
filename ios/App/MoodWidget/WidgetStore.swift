import Foundation

/// O retrato que o app deixa pros widgets (src/app/core/widget-snapshot.ts). Fica só neste aparelho, na pasta
/// que o app e o widget dividem, fora do backup. Nada daqui vai pro log.
enum WidgetStore {
    private static var file: URL? { path("widget.json") }
    /// A hora do último toque no sininho que o widget viu (Novidade.swift). A data do arquivo é a da última olhada.
    private static var rung: URL? { path("sininho.txt") }

    private static func path(_ name: String) -> URL? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "AppGroup") as? String else { return nil }
        return FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appendingPathComponent(name)
    }

    static func save(_ json: String) throws {
        guard let file, let rung else { throw CocoaError(.fileNoSuchFile) }
        let before = read().sininho?.url
        try write(json, to: file)
        let after = read().sininho
        // Saiu da conta, desfez o par ou trocou de sininho: a hora guardada não vale mais.
        if after == nil || after?.url != before { try? FileManager.default.removeItem(at: rung) }
        // O app acabou de ver tudo: o widget não precisa olhar de novo agora.
        if after != nil { try? write((try? String(contentsOf: rung, encoding: .utf8)) ?? "", to: rung) }
    }

    static var checked: Date? {
        rung.flatMap { try? FileManager.default.attributesOfItem(atPath: $0.path)[.modificationDate] as? Date }
    }

    /// Guarda o toque, se o sininho ainda for o mesmo de quando a busca começou.
    static func ring(_ url: String, at: String?) {
        guard let rung, read().sininho?.url == url else { return }
        try? write(at ?? "", to: rung)
    }

    private static func write(_ text: String, to file: URL) throws {
        var file = file
        // O widget redesenha com o celular bloqueado: a trava mais forte do sistema deixaria ele em branco.
        try Data(text.utf8).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try file.setResourceValues(values)
    }

    /// Sem arquivo, ou com um que não dá pra ler, é como quem ainda não entrou.
    static func read() -> Snapshot {
        guard let file, let data = try? Data(contentsOf: file) else { return Snapshot() }
        var snapshot = (try? JSONDecoder().decode(Snapshot.self, from: data)) ?? Snapshot()
        if let bell = snapshot.sininho, let rung, let at = Snapshot.date(try? String(contentsOf: rung, encoding: .utf8)) {
            snapshot.novidade = Snapshot.date(bell.visto).map { at > $0 } ?? true
        }
        return snapshot
    }
}

struct Snapshot: Decodable {
    struct Mood: Decodable {
        var emoji: String
        var nome: String
        var cara: String?
    }

    /// O que a pessoa deixou aparecer com o celular bloqueado, além do humor.
    struct Lock: Decodable {
        struct Note: Decodable {
            var texto: String
            var emoji: String?
            var foto: Bool
            var em: String?
        }

        var recado: Note?
        var desenho: Bool
    }

    struct Note: Decodable {
        var texto: String
        var emoji: String?
        var foto: Bool
        var desenho: Bool?
        var meu: Bool
        var em: String?
    }

    struct Stroke: Decodable {
        var c: String
        var e: Double
        var p: [Double]
    }

    struct Drawing: Decodable {
        var tracos: [Stroke]
        var em: String?
    }

    /// Onde olhar se o par mandou algo, e até quando o app já viu. Só existe com o namoro aberto.
    struct Bell: Decodable {
        var url: String
        var visto: String?
    }

    var estado = "sem_login"
    var cores: [String: String]?
    var vistoEm: String?
    var humor: Mood?
    var humorEm: String?
    var assunto: String?
    var recado: Note?
    var recadoEscondido: Bool?
    var desenho: Drawing?
    var bloqueio: Lock?
    var sininho: Bell?
    /// Não vem do app: é o WidgetStore que compara.
    var novidade: Bool?
    /// Cada conexão confirmada pelos dois, pelo código que o widget guarda na escolha (widgetKey, no app).
    var pessoas: [String: Snapshot]?
    /// A lista da tela de escolha.
    var lista: [Conexao]?
    /// Só nas pessoas: primeiro nome, "namoro" ou "amizade", e a cor do humor dela.
    var nome: String?
    var tipo: String?
    var corHumor: String?

    struct Conexao: Decodable {
        var chave: String
        var nome: String
        var tipo: String
    }

    /// O que mostra um widget em que a pessoa escolheu alguém. Sem escolha: o de sempre, o namoro.
    /// Conexão que não está mais no arquivo (desfeita, bloqueada): pede outra escolha, sem nada do que tinha.
    func para(_ chave: String?) -> Snapshot {
        guard let chave, estado != "sem_login" else { return self }
        var out = pessoas?[chave] ?? Snapshot(estado: "escolher")
        out.cores = cores
        if let cor = out.corHumor { out.cores?["humor"] = cor }
        out.vistoEm = vistoEm
        // Só o namoro tem sininho, e é o mesmo do retrato.
        out.novidade = out.sininho != nil && out.sininho?.url == sininho?.url ? novidade : nil
        return out
    }

    /// O banco manda mais casas que o app: a conta é em milésimos.
    static func date(_ iso: String?) -> Date? {
        guard let iso = iso?.replacingOccurrences(of: #"(\.\d{3})\d+"#, with: "$1", options: .regularExpression) else { return nil }
        let format = ISO8601DateFormatter()
        format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return format.date(from: iso) ?? ISO8601DateFormatter().date(from: iso)
    }
}
