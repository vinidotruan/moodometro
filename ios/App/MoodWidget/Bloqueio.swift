import SwiftUI
import WidgetKit

/// Tela de bloqueio: qualquer pessoa lê sem desbloquear. Sai só o humor do par; o recado e o desenho, se a pessoa ligou no Perfil.
/// O assunto do humor nunca aparece aqui.
struct WidgetBloqueio: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "WidgetBloqueio", intent: EscolherPessoa.self, provider: EscolhaProvider()) { entry in
            BloqueioView(now: entry).widgetURL(URL(string: "com.moodometro.app://janela"))
        }
        .configurationDisplayName("Humor do par")
        .description("Como o seu par está, na tela de bloqueio. Dá pra escolher outra pessoa; o nome não aparece.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

private struct BloqueioView: View {
    @Environment(\.widgetFamily) private var family
    let now: Moment

    var body: some View {
        switch family {
        case .accessoryInline: line.noBack()
        case .accessoryCircular: round.noBack()
        default: wide.noBack()
        }
    }

    // MARK: O que mostrar

    private var ok: Bool { now.data.estado == "ok" }
    private var mood: Snapshot.Mood? { ok ? now.data.humor : nil }

    /// Um dos dois, o mais novo. Velhos demais não aparecem: só o app sabe se já foram apagados.
    private var extra: (note: Snapshot.Lock.Note?, drawing: Snapshot.Drawing?) {
        guard ok, !now.stale, let lock = now.data.bloqueio else { return (nil, nil) }
        let drawing = lock.desenho ? now.data.desenho : nil
        guard let note = lock.recado else { return (nil, drawing) }
        guard let drawing else { return (note, nil) }
        let newer = (Moment.parse(drawing.em) ?? .distantPast) > (Moment.parse(note.em) ?? .distantPast)
        return newer ? (nil, drawing) : (note, nil)
    }

    private var title: String {
        switch now.data.estado {
        case "ok": return mood?.nome ?? "Sem humor"
        case "sem_login": return "Entre no app"
        case "sem_par": return "Sem par"
        case "escolher": return "Escolha a pessoa"
        default: return "Confira seu par"
        }
    }

    private var below: String {
        switch now.data.estado {
        case "ok":
            if now.news { return Moment.newsText }
            guard mood != nil else { return "por enquanto" }
            return now.today(now.data.humorEm) ? "\(now.lockWho), \(hour)" : hour
        case "sem_par": return "Toque e convide"
        case "escolher": return "Edite o widget"
        default: return "Toque pra abrir"
        }
    }

    /// "14:20" se for de hoje, "sáb., 13/12" se não for.
    private var hour: String {
        let text = now.hour(now.data.humorEm)
        return now.today(now.data.humorEm) ? text.components(separatedBy: ", ").last ?? text : text
    }

    private var sign: Face {
        switch now.data.estado {
        case "ok": return .none
        case "sem_login", "sem_par": return .plus
        default: return .ask
        }
    }

    // MARK: Os três modelos

    @ViewBuilder private func face(_ side: CGFloat) -> some View {
        if let mood, Face(rawValue: mood.cara ?? "") == nil {
            // Humor criado pela pessoa: o emoji dela, que o iPhone mostra num tom só.
            Text(mood.emoji).font(.system(size: side * 0.8)).minimumScaleFactor(0.5).frame(width: side, height: side)
        } else {
            (Face(rawValue: mood?.cara ?? "") ?? sign).view.frame(width: side, height: side)
        }
    }

    private var round: some View {
        ZStack {
            AccessoryWidgetBackground()
            GeometryReader { area in
                face(min(area.size.width, area.size.height) * 0.7).position(x: area.size.width / 2, y: area.size.height / 2)
            }
        }
        .overlay(alignment: .topTrailing) { if now.news { dot } }
        .privacySensitive()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(mood == nil ? "\(title), \(below)" : "\(now.lockWho): \(title), \(now.news ? "tem novidade" : hour)")
    }

    private var dot: some View {
        Circle().frame(width: 10, height: 10).padding(4).widgetAccentable()
    }

    private var wide: some View {
        let extra = extra
        return ZStack {
            AccessoryWidgetBackground().clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            if let drawing = extra.drawing {
                StrokesView(strokes: drawing.tracos, single: true, trim: true).padding(6)
                    .accessibilityElement().accessibilityLabel(now.news ? "Último desenho. Tem novidade" : "Último desenho")
                    .overlay(alignment: .topTrailing) { if now.news { dot } }
            } else {
                HStack(spacing: 8) {
                    face(extra.note == nil ? 38 : 28)
                    if let note = extra.note {
                        VStack(alignment: .leading, spacing: 0) {
                            if now.news { Text(Moment.newsText).font(.system(.caption2, design: .rounded).weight(.medium)).lineLimit(1).widgetAccentable() }
                            Text(text(note)).font(.system(.footnote, design: .rounded).weight(.semibold)).lineLimit(now.news ? 2 : 3)
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 0) {
                            Text(title).font(.system(.headline, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6).widgetAccentable()
                            Text(below).font(.system(.footnote, design: .rounded).weight(.medium)).lineLimit(1).minimumScaleFactor(0.7)
                        }
                    }
                    Spacer(minLength: 0)
                }
                .padding(.leading, 8).padding(.trailing, 4)
                .accessibilityElement(children: .combine)
            }
        }
        .privacySensitive()
    }

    /// Nesta linha o iPhone só aceita um texto e uma imagem; o emoji criado pela pessoa vai dentro do texto.
    @ViewBuilder private var line: some View {
        let words = ok && mood != nil ? "\(title), \(now.news ? "tem novidade" : hour)" : now.data.estado == "sem_par" ? "Convide seu par" : title
        if let mood, Face(rawValue: mood.cara ?? "") == nil {
            Text("\(mood.emoji) \(words)").privacySensitive()
        } else {
            Label { Text(words) } icon: { (Face(rawValue: mood?.cara ?? "") ?? sign).image }.privacySensitive()
        }
    }

    private func text(_ note: Snapshot.Lock.Note) -> String {
        let body = [note.texto, note.emoji ?? ""].filter { !$0.isEmpty }.joined(separator: " ")
        guard note.foto else { return body }
        return body.isEmpty ? "📷 Uma foto no mural" : "📷 " + body
    }
}

/// As carinhas em traço da folha de desenho, num quadrado de 48 por 48. O iPhone tira as cores desta tela, e um emoji vira um borrão.
private enum Face: String {
    case alegre, choroso, cansado, carente, irritado, animado
    case none = "-", plus = "+", ask = "?"

    static let side: CGFloat = 48

    var view: some View {
        Canvas { canvas, size in draw(canvas, size) }
    }

    var image: Image {
        Image(size: CGSize(width: 18, height: 18)) { canvas in draw(canvas, CGSize(width: 18, height: 18)) }.renderingMode(.template)
    }

    private func draw(_ context: GraphicsContext, _ size: CGSize) {
        var canvas = context
        canvas.scaleBy(x: size.width / Self.side, y: size.height / Self.side)
        let dash: [CGFloat] = [.none, .plus, .ask].contains(self) ? [4, 5] : []
        canvas.stroke(Path(ellipseIn: CGRect(x: 4, y: 4, width: 40, height: 40)), with: .foreground, style: Self.pen(dash))
        canvas.stroke(Path(lines), with: .foreground, style: Self.pen())
    }

    private static func pen(_ dash: [CGFloat] = []) -> StrokeStyle {
        StrokeStyle(lineWidth: 2.6, lineCap: .round, lineJoin: .round, dash: dash)
    }

    private func lines(_ path: inout Path) {
        func line(_ p: CGFloat...) {
            path.move(to: CGPoint(x: p[0], y: p[1]))
            for i in stride(from: 2, to: p.count, by: 2) { path.addLine(to: CGPoint(x: p[i], y: p[i + 1])) }
        }
        func curve(_ p: CGFloat...) {
            path.move(to: CGPoint(x: p[0], y: p[1]))
            for i in stride(from: 2, to: p.count, by: 6) {
                path.addCurve(
                    to: CGPoint(x: p[i + 4], y: p[i + 5]),
                    control1: CGPoint(x: p[i], y: p[i + 1]), control2: CGPoint(x: p[i + 2], y: p[i + 3])
                )
            }
        }
        func eyes(_ left: CGFloat, _ right: CGFloat, _ y: CGFloat) {
            line(left, y, left, y + 0.5)
            line(right, y, right, y + 0.5)
        }
        switch self {
        case .alegre:
            eyes(17, 31, 20)
            curve(15, 28, 19, 35, 29, 35, 33, 28)
        case .choroso:
            eyes(17, 31, 20)
            curve(16, 33, 20, 27, 28, 27, 32, 33)
            curve(33, 24, 31, 27, 31, 29, 33, 30, 35, 29, 35, 27, 33, 24)
        case .cansado:
            line(13, 21, 20, 21)
            line(28, 21, 35, 21)
            line(19, 32, 29, 32)
        case .carente:
            path.addEllipse(in: CGRect(x: 14, y: 18, width: 6, height: 6))
            path.addEllipse(in: CGRect(x: 28, y: 18, width: 6, height: 6))
            curve(19, 33, 22, 30, 26, 30, 29, 33)
        case .irritado:
            line(12, 16, 20, 20)
            line(36, 16, 28, 20)
            eyes(17, 31, 24)
            line(17, 33, 31, 33)
        case .animado:
            line(13, 21, 17, 17, 21, 21)
            line(27, 21, 31, 17, 35, 21)
            line(14, 27, 34, 27)
            curve(34, 27, 32, 36, 16, 36, 14, 27)
        case .none:
            line(18, 24, 30, 24)
        case .plus:
            line(24, 16, 24, 32)
            line(16, 24, 32, 24)
        case .ask:
            curve(19, 20, 19, 13, 29, 13, 29, 20, 29, 24, 24, 23, 24, 28)
            line(24, 33, 24, 33.5)
        }
    }
}

private extension View {
    /// Do iOS 17 em diante o fundo precisa ser declarado, mesmo que a tela de bloqueio não use nenhum.
    @ViewBuilder func noBack() -> some View {
        if #available(iOS 17, *) { containerBackground(.clear, for: .widget) } else { self }
    }
}
