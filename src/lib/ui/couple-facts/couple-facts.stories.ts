import type { Meta, StoryObj } from '@storybook/angular-vite';
import { CoupleFact, CoupleFactsComponent } from './couple-facts.component';

const FACTS: CoupleFact[] = [
  { id: 'cor', label: 'Cor favorita', emoji: '🎨', example: 'Verde-água' },
  { id: 'serie', label: 'Série', emoji: '📺', example: 'A que eu sempre revejo' },
  { id: 'doce', label: 'Doce', emoji: '🍫', example: 'Brigadeiro de colher' },
];

const meta: Meta<CoupleFactsComponent> = {
  title: 'Componentes/Coisinhas do casal',
  component: CoupleFactsComponent,
  tags: ['autodocs'],
  argTypes: { edit: { action: 'edit' }, save: { action: 'save' } },
  args: { facts: FACTS, partnerName: 'Lucas', theirs: { cor: 'Verde-água', serie: 'Dark' }, mine: { cor: 'Lilás' }, editing: false },
  render: (args) => ({
    props: args,
    template: `<div style="max-width:350px"><mm-couple-facts [facts]="facts" [partnerName]="partnerName" [theirs]="theirs" [mine]="mine" [(editing)]="editing" (edit)="edit($event)" (save)="save($event)" /></div>`,
  }),
};
export default meta;
type Story = StoryObj<CoupleFactsComponent>;

export const LadoALado: Story = { name: 'Lado a lado' };
export const Editando: Story = { args: { editing: true } };
export const Vazio: Story = { args: { theirs: {}, mine: {} } };
