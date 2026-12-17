import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

const mocks = vi.hoisted(() => ({
  native: true,
  save: vi.fn(async (_: { json: string }) => undefined),
  lockScreen: vi.fn(async (_: { ask: boolean }) => ({ allowed: true, widget: false })),
  wallpaper: vi.fn(async () => undefined),
  opened: (_: { url: string }) => {},
  launch: '' as string,
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => (mocks.native ? 'android' : 'web'), isNativePlatform: () => mocks.native },
  registerPlugin: () => ({ save: mocks.save, lockScreen: mocks.lockScreen, wallpaper: mocks.wallpaper }),
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (_: string, fn: (e: { url: string }) => void) => void (mocks.opened = fn),
    getLaunchUrl: async () => ({ url: mocks.launch }),
  },
}));

import { AuthService } from './auth/auth.service';
import { ALL_READY, DataService, MuralPost, Person } from './data.service';
import { widgetContent, WidgetSnapshot, WidgetSource, WIDGET_TEXT_MAX } from './widget-snapshot';
import { catchWidgetTap } from './widget-tap';
import { WidgetService } from './widget.service';

const person = (over: Partial<Person> = {}): Person => ({
  id: 'uid-do-dany', name: 'Dany', relation: 'namoro', confirmedByMe: true, confirmedByThem: true,
  mood: 'carente', moodPhoto: 'data:image/jpeg;base64,FOTO', photo: 'data:image/jpeg;base64,PERFIL', topic: 'o fim de semana', when: '2026-12-17T05:00:00.000Z',
  theirWants: { sexo: 80 }, myWants: {}, theirFacts: { cor: 'Azul' }, myFacts: {}, changes: [], ready: ALL_READY, ...over,
});
const note = (over: Partial<MuralPost> = {}): MuralPost => ({
  id: 'recado-1', text: 'Saudade', photo: 'data:image/jpeg;base64,FOTO', emoji: '💜', mine: false, createdAt: '2026-12-17T06:00:00.000Z', ...over,
});
const source = (over: Partial<WidgetSource> = {}): WidgetSource => ({
  signedIn: true, loading: false, failed: false, people: [person()], murals: { 'uid-do-dany': [note()] }, showNote: true,
  lock: { note: false, drawing: false, card: false }, ...over,
});

describe('retrato do widget', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-17T12:00:00.000Z') }));
  afterEach(() => vi.useRealTimers());

  it('leva humor, assunto e o último recado, sem nome, foto, id ou parte íntima', () => {
    const got = widgetContent(source())!;
    expect(got).toEqual({
      v: 1, estado: 'ok', humor: { emoji: '🥺', nome: 'Carente', cara: 'carente' }, humorEm: '2026-12-17T05:00:00.000Z',
      assunto: 'o fim de semana', recado: { texto: 'Saudade', emoji: '💜', foto: true, desenho: false, meu: false, em: '2026-12-17T06:00:00.000Z' },
      recadoEscondido: false, desenho: null, bloqueio: { recado: null, desenho: false, aviso: false }, sininho: null,
    });
    expect(JSON.stringify(got)).not.toMatch(/Dany|base64|uid-do-dany|recado-1|sexo|Azul/);
  });

  it('recado de quando era amizade não vai pra tela de início nem pra de bloqueio', () => {
    const friends = [note({ friend: true, text: 'da amizade' }), note({ friend: true, text: '', photo: undefined, drawing: '1;10,500,330' })];
    const got = widgetContent(source({ murals: { 'uid-do-dany': friends }, lock: { note: true, drawing: true, card: true } }))!;
    expect([got.recado, got.desenho, got.bloqueio!.recado]).toEqual([null, null, null]);
    expect(widgetContent(source({ murals: { 'uid-do-dany': [...friends, note()] } }))!.recado!.texto).toBe('Saudade');
  });

  it('só namoro confirmado pelos dois', () => {
    for (const p of [person({ confirmedByMe: false }), person({ confirmedByThem: false }), person({ relation: 'amizade' }), person({ pending: true })]) {
      expect(widgetContent(source({ people: [p] }))).toEqual({ v: 1, estado: 'sem_par' });
    }
  });

  it('leva o endereço do sininho só com o namoro aberto', () => {
    const bell = { url: 'https://exemplo/bells/abc', at: '2026-12-17T06:00:00.000Z' };
    expect(widgetContent(source({ people: [person({ bell })] }))!.sininho).toEqual({ url: bell.url, visto: bell.at });
    for (const s of [source({ signedIn: false, people: [person({ bell })] }), source({ people: [person({ bell, confirmedByThem: false })] })]) {
      expect(JSON.stringify(widgetContent(s))).not.toContain('bells/');
    }
  });

  it('carregando, com erro ou sem saber tudo: não mexe no retrato', () => {
    expect(widgetContent(source({ loading: true }))).toBeNull();
    expect(widgetContent(source({ people: [], failed: true }))).toBeNull();
    for (const k of ['status', 'mural', 'bell'] as const) {
      expect(widgetContent(source({ people: [person({ ready: { ...ALL_READY, [k]: false } })] }))).toBeNull();
    }
  });

  it('fora da conta não sobra nada de ninguém', () => {
    expect(widgetContent(source({ signedIn: false }))).toEqual({ v: 1, estado: 'sem_login' });
  });

  it('recado desligado nem vai pro arquivo; texto comprido é cortado sem quebrar emoji', () => {
    const off = widgetContent(source({ showNote: false }))!;
    expect(off.recado).toBeNull();
    expect(off.recadoEscondido).toBe(true);
    expect(JSON.stringify(off)).not.toContain('Saudade');
    const long = widgetContent(source({ murals: { 'uid-do-dany': [note({ text: '💜'.repeat(200) })] } }))!;
    expect([...long.recado!.texto]).toHaveLength(WIDGET_TEXT_MAX);
    expect(long.recado!.texto).toBe('💜'.repeat(WIDGET_TEXT_MAX - 1) + '…');
  });

  it('recado desligado esconde também o assunto do humor, e o humor fica', () => {
    const off = widgetContent(source({ showNote: false }))!;
    expect(off.assunto).toBeNull();
    expect(off.humor).toEqual({ emoji: '🥺', nome: 'Carente', cara: 'carente' });
    expect(JSON.stringify(off)).not.toContain('fim de semana');
  });

  it('leva o último desenho recebido, nunca o meu, e só se o formato for válido', () => {
    const murals = (...posts: MuralPost[]) => ({ murals: { 'uid-do-dany': posts } });
    const mine = note({ id: 'm', mine: true, text: '', photo: undefined, emoji: undefined, drawing: '1;00,1,1' });
    const theirs = note({ id: 't', text: '', photo: undefined, emoji: undefined, drawing: '1;12,500,330,480,230', createdAt: '2026-12-16T06:00:00.000Z' });
    const got = widgetContent(source(murals(mine, theirs)))!;
    expect(got.desenho).toEqual({ tracos: [{ c: '#D64545', e: 48, p: [500, 330, 480, 230] }], em: '2026-12-16T06:00:00.000Z' });
    expect(got.recado).toMatchObject({ desenho: true, meu: true, foto: false });
    expect(widgetContent(source(murals(mine)))!.desenho).toBeNull();
    expect(widgetContent(source(murals({ ...theirs, drawing: '<svg>' })))!.desenho).toBeNull();
  });

  it('desenho de mais de 30 dias sai do aparelho, e o recado de antes aparece no lugar', () => {
    const drawn = (createdAt: string) => note({ id: 'd', text: '', photo: undefined, emoji: undefined, drawing: '1;12,500,330,480,230', createdAt });
    const got = (createdAt: string) => widgetContent(source({ murals: { 'uid-do-dany': [drawn(createdAt), note()] } }))!;
    expect(got('2026-11-17T12:00:01.000Z').desenho).not.toBeNull();
    const old = got('2026-11-17T11:59:59.000Z');
    expect(old.desenho).toBeNull();
    expect(old.recado).toMatchObject({ texto: 'Saudade', desenho: false });
  });

  it('tela de bloqueio: recado só com a chave ligada, nunca o meu nem o assunto', () => {
    const posts = [note({ id: 'm', mine: true, text: 'Escrito por mim' }), note({ id: 'd', text: '', drawing: '1;12,500,330,480,230' }), note()];
    const murals = { 'uid-do-dany': posts };
    expect(widgetContent(source({ murals }))!.bloqueio).toEqual({ recado: null, desenho: false, aviso: false });
    // As duas chaves são separadas: a da tela inicial não manda na de bloqueio.
    const on = widgetContent(source({ murals, showNote: false, lock: { note: true, drawing: true, card: true } }))!.bloqueio;
    expect(on).toEqual({ recado: { texto: 'Saudade', emoji: '💜', foto: true, em: '2026-12-17T06:00:00.000Z' }, desenho: true, aviso: true });
    expect(JSON.stringify(on)).not.toMatch(/fim de semana|Escrito por mim|base64/);
  });

  it('humor criado pela pessoa não tem carinha em traço', () => {
    expect(widgetContent(source({ people: [person({ mood: 'c-preguica' })] }))!.humor).toEqual({ emoji: '🙂', nome: 'Humor', cara: null });
  });

  it('sem humor: não inventa hora nem assunto', () => {
    expect(widgetContent(source({ people: [person({ mood: null })] }))).toMatchObject({ humor: null, humorEm: null, assunto: null });
  });
});

describe('serviço do widget', () => {
  const ready = signal(false);
  const signedIn = signal(false);
  const data = { loading: signal(true), error: signal<string | null>(null), people: signal<Person[]>([]), murals: signal<Record<string, MuralPost[]>>({}) };
  const navigateByUrl = vi.fn();
  const saved = () => mocks.save.mock.calls.map(([o]) => JSON.parse(o.json) as WidgetSnapshot);

  beforeEach(() => {
    mocks.native = true;
    mocks.save.mockClear();
    mocks.lockScreen.mockClear();
    mocks.lockScreen.mockResolvedValue({ allowed: true, widget: false });
    navigateByUrl.mockClear();
    localStorage.clear();
    ready.set(false);
    signedIn.set(false);
    data.loading.set(true);
    data.people.set([]);
    data.murals.set({});
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { ready, signedIn } },
        { provide: DataService, useValue: data },
        { provide: Router, useValue: { navigateByUrl } },
      ],
    });
  });

  it('abrir o app não apaga o widget: espera a sessão voltar e os dados chegarem', () => {
    TestBed.inject(WidgetService);
    TestBed.tick();
    signedIn.set(true);
    ready.set(true);
    TestBed.tick();
    expect(mocks.save).not.toHaveBeenCalled();
    data.people.set([person()]);
    data.murals.set({ 'uid-do-dany': [note()] });
    data.loading.set(false);
    TestBed.tick();
    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({ estado: 'ok', humor: { nome: 'Carente' } });
    // Nada mudou: não grava de novo.
    data.people.set([person()]);
    TestBed.tick();
    expect(saved()).toHaveLength(1);
  });

  it('sair da conta apaga o conteúdo na hora, e é a última coisa gravada', () => {
    signedIn.set(true);
    ready.set(true);
    data.loading.set(false);
    data.people.set([person()]);
    TestBed.inject(WidgetService);
    TestBed.tick();
    signedIn.set(false);
    TestBed.tick();
    data.people.set([]);
    TestBed.tick();
    const last = saved().at(-1)!;
    expect(last.estado).toBe('sem_login');
    expect(Object.keys(last).sort()).toEqual(['cores', 'estado', 'v', 'vistoEm']);
  });

  it('tela de bloqueio começa desligada, e sair da conta desliga tudo', async () => {
    signedIn.set(true);
    ready.set(true);
    const w = TestBed.inject(WidgetService);
    TestBed.tick();
    const all = () => [w.lockNote(), w.lockDrawing(), w.lockCard()];
    expect(all()).toEqual([false, false, false]);
    expect(await w.turnCardOn()).toBe(true);
    w.lockNote.set(true);
    w.lockDrawing.set(true);
    TestBed.tick();
    expect(all()).toEqual([true, true, true]);
    expect(localStorage.getItem('mm.bloqueio.recado')).toBe('true');
    signedIn.set(false);
    TestBed.tick();
    expect(all()).toEqual([false, false, false]);
    TestBed.tick();
    expect(localStorage.getItem('mm.bloqueio.recado')).toBe('false');
  });

  it('sem permissão de avisos, a chave do humor não fica ligada', async () => {
    localStorage.setItem('mm.bloqueio.aviso', 'true');
    mocks.lockScreen.mockResolvedValue({ allowed: false, widget: true });
    const w = TestBed.inject(WidgetService);
    expect(mocks.lockScreen).toHaveBeenCalledWith({ ask: false });
    await vi.waitFor(() => expect(w.lockCard()).toBe(false));
    expect(w.lockWidget()).toBe(true);
    expect(await w.turnCardOn()).toBe(false);
    expect(w.lockCard()).toBe(false);
  });

  it('tocar no widget abre a janela, e o endereço do Spotify não', () => {
    TestBed.inject(WidgetService);
    mocks.opened({ url: 'com.moodometro.app://spotify?code=x' });
    expect(navigateByUrl).not.toHaveBeenCalled();
    mocks.opened({ url: 'com.moodometro.app://janela' });
    expect(navigateByUrl).toHaveBeenCalledWith('/janela');
    mocks.opened({ url: 'com.moodometro.app://desenho' });
    expect(navigateByUrl).toHaveBeenLastCalledWith('/desenho');
  });

  it('app fechado: o toque já abre na janela', async () => {
    const before = location.href;
    mocks.launch = 'com.moodometro.app://janela';
    await catchWidgetTap();
    expect(location.hash).toBe('#/janela');
    history.replaceState(null, '', before);
  });

  it('no site não grava nada', () => {
    mocks.native = false;
    signedIn.set(true);
    ready.set(true);
    data.loading.set(false);
    data.people.set([person()]);
    expect(TestBed.inject(WidgetService).supported).toBe(false);
    TestBed.tick();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
