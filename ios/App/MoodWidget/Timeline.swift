import Foundation
import WidgetKit

/// O retrato visto numa certa hora: "hoje" vira data à meia-noite sem o app precisar abrir.
struct Moment: TimelineEntry {
    /// Depois disto o recado e o desenho saem da tela: a pessoa pode já ter apagado, e só o app sabe.
    static let staleAfter: TimeInterval = 7 * 24 * 60 * 60

    /// O desenho some depois disto, mesmo sem abrir o app (DRAWING_LIFE_MS, em backend/types.ts).
    static let drawingLife: TimeInterval = 30 * 24 * 60 * 60

    let date: Date
    let data: Snapshot

    init(date: Date, data: Snapshot) {
        func expired(_ iso: String?) -> Bool {
            Moment.parse(iso).map { date.timeIntervalSince($0) >= Moment.drawingLife } ?? false
        }
        var data = data
        if expired(data.desenho?.em) { data.desenho = nil }
        if data.recado?.desenho == true, expired(data.recado?.em) { data.recado = nil }
        self.date = date
        self.data = data
    }

    var stale: Bool {
        guard let seen = Moment.parse(data.vistoEm) else { return true }
        return date.timeIntervalSince(seen) >= Moment.staleAfter
    }

    func today(_ iso: String?) -> Bool {
        Moment.parse(iso).map { Calendar.current.isDate($0, inSameDayAs: date) } ?? false
    }

    /// Sempre a hora fixa, nunca "há pouco": o widget não é ao vivo e não pode parecer.
    func hour(_ iso: String?) -> String {
        guard let at = Moment.parse(iso) else { return "" }
        let format = DateFormatter()
        format.locale = Locale(identifier: "pt_BR")
        format.dateFormat = today(iso) ? "'hoje,' HH:mm" : "EEE, dd/MM"
        return format.string(from: at)
    }

    /// Entra no lugar de uma linha pequena: o que já estava na tela continua.
    static let newsText = "● Tem novidade"
    var news: Bool { data.estado == "ok" && data.novidade == true }

    /// Quem aparece no alto: o primeiro nome no widget com escolha, "Seu par" no de sempre.
    var who: String { data.nome ?? "Seu par" }
    /// Na tela de bloqueio, qualquer um lê: nada de nome.
    var lockWho: String { data.tipo == "amizade" ? "Amizade" : "Seu par" }

    static func parse(_ iso: String?) -> Date? {
        Snapshot.date(iso)
    }
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Moment { .example }

    func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) {
        completion(context.isPreview ? .example : Moment(date: .now, data: WidgetStore.read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
        Task {
            await Novidade.check()
            completion(Provider.timeline(WidgetStore.read()))
        }
    }

    static func timeline(_ data: Snapshot) -> Timeline<Moment> {
        var dates = [Date.now]
        if let midnight = Calendar.current.nextDate(after: .now, matching: DateComponents(hour: 0), matchingPolicy: .nextTime) {
            dates.append(midnight)
        }
        if let seen = Moment.parse(data.vistoEm) { dates.append(seen.addingTimeInterval(Moment.staleAfter)) }
        if let drawn = Moment.parse(data.desenho?.em) { dates.append(drawn.addingTimeInterval(Moment.drawingLife)) }
        let entries = dates.filter { $0 >= dates[0] }.sorted().map { Moment(date: $0, data: data) }
        // O conteúdo só chega quando o app abre, e é ele que pede pra redesenhar. Sozinho, o widget só olha se tem novidade.
        return Timeline(entries: entries, policy: data.sininho == nil ? .never : .after(.now.addingTimeInterval(Novidade.every)))
    }
}

extension Moment {
    /// O que aparece na lista de widgets do iPhone. Nunca é o dado da pessoa.
    static var example: Moment {
        let day = Calendar.current.startOfDay(for: .now)
        func at(_ hour: Double, _ minute: Double) -> String {
            ISO8601DateFormatter().string(from: day.addingTimeInterval((hour * 60 + minute) * 60))
        }
        return Moment(
            date: day.addingTimeInterval(15 * 60 * 60),
            data: Snapshot(
                estado: "ok",
                vistoEm: at(14, 31),
                humor: .init(emoji: "😊", nome: "Alegre", cara: "alegre"),
                humorEm: at(14, 20),
                assunto: "o fim de semana",
                recado: .init(texto: "Guardei o último pedaço de bolo pra você", emoji: "🍰", foto: false, meu: false, em: at(13, 2)),
                desenho: .init(
                    tracos: [
                        .init(c: "#D64545", e: 26, p: [500, 330, 480, 230, 390, 190, 290, 210, 230, 300, 240, 420, 330, 560, 430, 660, 500, 760, 570, 660, 670, 560, 760, 420, 770, 300, 710, 210, 610, 190, 520, 230, 500, 330]),
                        .init(c: "#2F6FDB", e: 26, p: [425, 375]),
                        .init(c: "#2F6FDB", e: 26, p: [575, 375]),
                        .init(c: "#2E8B57", e: 16, p: [405, 485, 450, 535, 500, 550, 550, 535, 595, 485]),
                    ],
                    em: at(14, 31)
                )
            )
        )
    }
}
