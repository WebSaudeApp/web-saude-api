import { carregarAmbienteDeTeste, resumirAmbiente } from './ambiente-de-teste';

// QA-07 (#58): uma vez por execução de `npm test`. Aborta a execução inteira antes do
// primeiro teste se o ambiente apontar para fora, e escreve uma linha só com o banco em uso.
export default function globalSetup(): void {
  const ambiente = carregarAmbienteDeTeste();
  console.log(`\n${resumirAmbiente(ambiente)}`);
}
