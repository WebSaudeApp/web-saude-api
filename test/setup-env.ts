import 'reflect-metadata';
import { carregarAmbienteDeTeste } from './ambiente-de-teste';

// QA-07 (#58): roda em cada arquivo de teste, antes de qualquer módulo da aplicação.
// Aborta (lança) se o banco ou o Elasticsearch apontarem para um host remoto.
carregarAmbienteDeTeste();
