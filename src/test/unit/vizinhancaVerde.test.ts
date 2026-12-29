import { describe, it, expect, beforeEach, vi } from 'vitest';
import { isPublicPathname } from '../../routes/publicPath';
import {
  ADMIN_PANEL_ROLES,
  GLOBAL_MANAGEMENT_ROLES,
  VIZINHANCA_ADMIN_ROLES,
  PLANTING_COLLABORATOR_ROLES,
  REFORESTATION_MAP_ROLES,
  FAMILIES_MANAGEMENT_ROLES,
  SCIENTIFIC_CATALOG_ROLES,
  USER_MANAGEMENT_ROLES,
  GLOBAL_MAP_ROLES,
  LOCAL_PROJECT_ROLES,
} from '../../routes/roleConstants';
import { sanitizeOrgaoConteudo } from '../../pages/landingpage/morfologiaSanitize';

interface MockResponse {
  data: unknown;
  error: Error | null;
  count?: number | null;
}

const hoisted = vi.hoisted(() => {
  const selectResponses: Record<string, MockResponse> = {};
  const singleResponses: Record<string, MockResponse> = {};
  const deleteResponses: Record<string, MockResponse> = {};
  const events: string[] = [];

  const deleteSpies: Record<string, ReturnType<typeof vi.fn<() => void>>> = {
    plantios_vizinhanca: vi.fn<() => void>(),
    biomas_vizinhanca: vi.fn<() => void>(),
  };

  const mockDeleteImageVariants = vi.fn(async (_urls: (string | null | undefined)[]) => {
    void _urls;
    events.push('storage.deleteImageVariants');
  });

  const mockFetchProfileNames = vi.fn(async (ids: string[]) => {
    const map = new Map<string, string>();
    for (const id of ids) {
      map.set(id, `Nome ${id}`);
    }
    return map;
  });

  const mockRpc = vi.fn(async (_fn: string, _params?: Record<string, unknown>) => {
    void _fn;
    void _params;
    return { data: { ok: true }, error: null };
  });

  function createBuilder(table: string) {
    let currentOp: 'select' | 'delete' = 'select';

    const builder = {
      select: vi.fn(() => {
        currentOp = 'select';
        return builder;
      }),
      delete: vi.fn(() => {
        currentOp = 'delete';
        events.push(`db.delete:${table}`);
        if (!deleteSpies[table]) {
          deleteSpies[table] = vi.fn<() => void>();
        }
        deleteSpies[table]();
        return builder;
      }),
      eq: vi.fn(() => builder),
      order: vi.fn(() => builder),
      single: vi.fn(() =>
        Promise.resolve(singleResponses[table] ?? { data: null, error: null })
      ),
      then: (
        onFulfilled?: ((value: MockResponse) => unknown) | null,
        onRejected?: ((reason: unknown) => unknown) | null
      ) => {
        const res =
          currentOp === 'delete'
            ? deleteResponses[table]
            : selectResponses[table];
        return Promise.resolve(res ?? { data: null, error: null }).then(
          onFulfilled ?? undefined,
          onRejected ?? undefined
        );
      },
    };

    return builder;
  }

  const mockFrom = vi.fn((table: string) => createBuilder(table));

  return {
    selectResponses,
    singleResponses,
    deleteResponses,
    events,
    deleteSpies,
    mockDeleteImageVariants,
    mockFetchProfileNames,
    mockRpc,
    mockFrom,
  };
});

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: hoisted.mockFrom,
    rpc: hoisted.mockRpc,
  },
}));

vi.mock('../../utils/storage', () => ({
  deleteImageVariants: hoisted.mockDeleteImageVariants,
}));

vi.mock('../../services/profileNames', () => ({
  fetchProfileNames: hoisted.mockFetchProfileNames,
}));

import { vizinhancaRepo } from '../../services/vizinhancaRepo';

function resetRepoMocks() {
  vi.clearAllMocks();
  hoisted.events.length = 0;

  for (const key of Object.keys(hoisted.selectResponses)) {
    delete hoisted.selectResponses[key];
  }
  for (const key of Object.keys(hoisted.singleResponses)) {
    delete hoisted.singleResponses[key];
  }
  for (const key of Object.keys(hoisted.deleteResponses)) {
    delete hoisted.deleteResponses[key];
  }

  hoisted.mockDeleteImageVariants.mockImplementation(async (_urls) => {
    void _urls;
    hoisted.events.push('storage.deleteImageVariants');
  });

  hoisted.mockFetchProfileNames.mockImplementation(async (ids: string[]) => {
    const map = new Map<string, string>();
    for (const id of ids) {
      map.set(id, `Nome ${id}`);
    }
    return map;
  });

  hoisted.mockRpc.mockResolvedValue({ data: { ok: true }, error: null });
}

describe('Vizinhança Verde', () => {
  describe('isPublicPathname', () => {
    it.each([
      '/vizinhanca-verde',
      '/vizinhanca-verde/mata-atlantica',
      '/vizinhanca-verde/cerrado',
    ])('retorna true para rota pública do Vizinhança Verde: %s', (pathname) => {
      expect(isPublicPathname(pathname)).toBe(true);
    });

    it.each([
      '/vizinhanca-verde/painel',
      '/vizinhanca-verde/painel/123',
      '/vizinhanca-verde/solicitacoes',
      '/vizinhanca-verde/solicitacoes/123',
      '/participar-vizinhanca-verde',
      '/meus-plantios',
      '/mapa-reflorestamento',
      '/conteudo',
      '/conteudo/vizinhanca-verde',
    ])('retorna false para rota administrativa/restrita: %s', (pathname) => {
      expect(isPublicPathname(pathname)).toBe(false);
    });

    it.each([
      '/',
      '/home',
      '/catalogo',
      '/catalogo/especie/123',
      '/familias',
      '/familias/456',
      '/familias-catalogo',
      '/familias-catalogo/789',
      '/locais-publico',
      '/locais-publico/10',
      '/morfologia',
      '/morfologia/raiz',
      '/sobre',
      '/criador',
      '/privacidade',
      '/politica',
      '/termos',
      '/isencao',
      '/disclaimer',
      '/email-confirmed',
    ])('mantém retorno true para rota pública existente: %s', (pathname) => {
      expect(isPublicPathname(pathname)).toBe(true);
    });

    it.each(['/login', '/admin/login', '/users', '/species', '/projects'])(
      'mantém retorno false para rotas exclusivas do painel admin: %s',
      (pathname) => {
        expect(isPublicPathname(pathname)).toBe(false);
      }
    );
  });

  describe('Matriz de constantes em roleConstants.ts', () => {
    it('inclui Colaborador de Plantio apenas em ADMIN_PANEL_ROLES, PLANTING_COLLABORATOR_ROLES e REFORESTATION_MAP_ROLES', () => {
      expect(ADMIN_PANEL_ROLES).toContain('Colaborador de Plantio');
      expect(PLANTING_COLLABORATOR_ROLES).toContain('Colaborador de Plantio');
      expect(REFORESTATION_MAP_ROLES).toContain('Colaborador de Plantio');

      expect(GLOBAL_MANAGEMENT_ROLES).not.toContain('Colaborador de Plantio');
      expect(FAMILIES_MANAGEMENT_ROLES).not.toContain('Colaborador de Plantio');
      expect(SCIENTIFIC_CATALOG_ROLES).not.toContain('Colaborador de Plantio');
      expect(USER_MANAGEMENT_ROLES).not.toContain('Colaborador de Plantio');
      expect(GLOBAL_MAP_ROLES).not.toContain('Colaborador de Plantio');
      expect(LOCAL_PROJECT_ROLES).not.toContain('Colaborador de Plantio');
      expect(VIZINHANCA_ADMIN_ROLES).not.toContain('Colaborador de Plantio');
    });

    it('não inclui Gestor de Acervo em VIZINHANCA_ADMIN_ROLES nem em REFORESTATION_MAP_ROLES', () => {
      expect(VIZINHANCA_ADMIN_ROLES).not.toContain('Gestor de Acervo');
      expect(REFORESTATION_MAP_ROLES).not.toContain('Gestor de Acervo');
    });

    it('inclui Curador Mestre e Coordenador Científico em VIZINHANCA_ADMIN_ROLES e REFORESTATION_MAP_ROLES', () => {
      expect(VIZINHANCA_ADMIN_ROLES).toContain('Curador Mestre');
      expect(VIZINHANCA_ADMIN_ROLES).toContain('Coordenador Científico');

      expect(REFORESTATION_MAP_ROLES).toContain('Curador Mestre');
      expect(REFORESTATION_MAP_ROLES).toContain('Coordenador Científico');
    });
  });

  describe('vizinhancaRepo', () => {
    beforeEach(() => {
      resetRepoMocks();
    });

    it('listPlantios() não chama fetchProfileNames por padrão e chama quando includeCreatorNames é true', async () => {
      hoisted.selectResponses.plantios_vizinhanca = {
        data: [
          {
            id: 1,
            created_by: 'user-1',
            biomas_vizinhanca: { id: 10, nome: 'Mata Atlântica', slug: 'mata-atlantica' },
            especie: { id: 'esp-1', nome_cientifico: 'Handroanthus albus', nome_popular: 'Ipê-amarelo' },
            estados: { id: 35, nome: 'São Paulo', uf: 'SP' },
            municipios: { id: 3550308, nome: 'São Paulo' },
            plantios_vizinhanca_imagens: [],
          },
          {
            id: 2,
            created_by: 'user-2',
            biomas_vizinhanca: null,
            especie: null,
            estados: null,
            municipios: null,
            plantios_vizinhanca_imagens: [],
          },
        ],
        error: null,
      };

      const defaultResult = await vizinhancaRepo.listPlantios();
      expect(hoisted.mockFetchProfileNames).not.toHaveBeenCalled();
      expect(defaultResult[0].created_by_name).toBeNull();
      expect(defaultResult[1].created_by_name).toBeNull();

      const withNamesResult = await vizinhancaRepo.listPlantios({ includeCreatorNames: true });
      expect(hoisted.mockFetchProfileNames).toHaveBeenCalledTimes(1);
      expect(hoisted.mockFetchProfileNames).toHaveBeenCalledWith(['user-1', 'user-2']);
      expect(withNamesResult[0].created_by_name).toBe('Nome user-1');
      expect(withNamesResult[1].created_by_name).toBe('Nome user-2');
    });

    it('deletePlantio remove variantes de imagem do storage antes de chamar .delete() no banco', async () => {
      hoisted.selectResponses.plantios_vizinhanca_imagens = {
        data: [
          {
            url_imagem: 'https://storage.veridiasaber.com.br/plantios/a.jpg',
            url_thumbnail: 'https://storage.veridiasaber.com.br/plantios/a_thumb.jpg',
            url_micro: 'https://storage.veridiasaber.com.br/plantios/a_micro.jpg',
          },
        ],
        error: null,
      };
      hoisted.deleteResponses.plantios_vizinhanca = { data: null, error: null };

      await vizinhancaRepo.deletePlantio(42);

      expect(hoisted.mockDeleteImageVariants).toHaveBeenCalledWith([
        'https://storage.veridiasaber.com.br/plantios/a.jpg',
        'https://storage.veridiasaber.com.br/plantios/a_thumb.jpg',
        'https://storage.veridiasaber.com.br/plantios/a_micro.jpg',
      ]);
      expect(hoisted.deleteSpies.plantios_vizinhanca).toHaveBeenCalledTimes(1);
      expect(hoisted.events).toEqual([
        'storage.deleteImageVariants',
        'db.delete:plantios_vizinhanca',
      ]);
    });

    it('deletePlantio aborta e não chama .delete() no banco se a remoção do storage falhar', async () => {
      hoisted.selectResponses.plantios_vizinhanca_imagens = {
        data: [
          {
            url_imagem: 'https://storage.veridiasaber.com.br/plantios/a.jpg',
            url_thumbnail: null,
            url_micro: null,
          },
        ],
        error: null,
      };
      hoisted.mockDeleteImageVariants.mockRejectedValueOnce(new Error('Falha no storage'));

      await expect(vizinhancaRepo.deletePlantio(42)).rejects.toThrow('Falha no storage');
      expect(hoisted.deleteSpies.plantios_vizinhanca).not.toHaveBeenCalled();
    });

    it('deleteBioma remove a capa do storage antes de chamar .delete() no banco', async () => {
      hoisted.deleteResponses.biomas_vizinhanca = { data: null, error: null };

      await vizinhancaRepo.deleteBioma(
        7,
        'https://storage.veridiasaber.com.br/biomas/cerrado.webp'
      );

      expect(hoisted.mockDeleteImageVariants).toHaveBeenCalledWith([
        'https://storage.veridiasaber.com.br/biomas/cerrado.webp',
      ]);
      expect(hoisted.deleteSpies.biomas_vizinhanca).toHaveBeenCalledTimes(1);
      expect(hoisted.events).toEqual([
        'storage.deleteImageVariants',
        'db.delete:biomas_vizinhanca',
      ]);
    });

    it('deleteBioma busca a capa quando omitida, aborta e não chama .delete() no banco se o storage falhar', async () => {
      hoisted.singleResponses.biomas_vizinhanca = {
        data: { imagem_capa: 'https://storage.veridiasaber.com.br/biomas/amazonia.webp' },
        error: null,
      };
      hoisted.mockDeleteImageVariants.mockRejectedValueOnce(new Error('Erro ao apagar capa'));

      await expect(vizinhancaRepo.deleteBioma(9)).rejects.toThrow('Erro ao apagar capa');
      expect(hoisted.mockDeleteImageVariants).toHaveBeenCalledWith([
        'https://storage.veridiasaber.com.br/biomas/amazonia.webp',
      ]);
      expect(hoisted.deleteSpies.biomas_vizinhanca).not.toHaveBeenCalled();
    });

    it('analisarSolicitacao chama a RPC analisar_solicitacao_colaborador com os parâmetros corretos', async () => {
      await vizinhancaRepo.analisarSolicitacao({
        solicitacaoId: 15,
        aprovar: false,
        motivoRecusa: 'Documentação incompleta',
      });

      expect(hoisted.mockRpc).toHaveBeenCalledWith('analisar_solicitacao_colaborador', {
        p_solicitacao_id: 15,
        p_aprovar: false,
        p_motivo_recusa: 'Documentação incompleta',
      });
    });

    it('moderarPlantio chama a RPC moderar_plantio_vizinhanca com os parâmetros corretos', async () => {
      await vizinhancaRepo.moderarPlantio({
        plantioId: 33,
        status: 'rejeitado',
        motivoRejeicao: 'Imagem fora de foco',
      });

      expect(hoisted.mockRpc).toHaveBeenCalledWith('moderar_plantio_vizinhanca', {
        p_plantio_id: 33,
        p_status: 'rejeitado',
        p_motivo_rejeicao: 'Imagem fora de foco',
      });
    });
  });

  describe('sanitizeOrgaoConteudo para blocos ricos de biomas', () => {
    it('bloqueia <script>, onerror em <img> e links com esquema javascript:', () => {
      const payload = [
        '<script>alert("xss")</script>',
        '<img src="https://storage.veridiasaber.com.br/biomas/foto.jpg" onerror="alert(1)">',
        '[Link malicioso](javascript:alert(1))',
      ].join('\n\n');

      const sanitized = sanitizeOrgaoConteudo(payload);

      expect(sanitized).not.toContain('<script>');
      expect(sanitized).not.toContain('alert("xss")');
      expect(sanitized).not.toContain('onerror');
      expect(sanitized).not.toContain('javascript:');
      expect(sanitized).toContain('<img src="https://storage.veridiasaber.com.br/biomas/foto.jpg">');
    });

    it('preserva headings, listas e links https:// com rel="noopener noreferrer" quando target="_blank"', () => {
      const conteudo = [
        '## Preparo do berço',
        '- Cova com 60 cm de profundidade',
        '- Adubação orgânica inicial',
        '1. Regar logo após o plantio',
        '2. Monitorar nas primeiras semanas',
        '<a href="https://veridiasaber.com.br/guia" target="_blank">Guia técnico</a>',
      ].join('\n\n');

      const sanitized = sanitizeOrgaoConteudo(conteudo);

      expect(sanitized).toContain('<h2>Preparo do berço</h2>');
      expect(sanitized).toContain('<ul>');
      expect(sanitized).toContain('<li>');
      expect(sanitized).toContain('Cova com 60 cm de profundidade');
      expect(sanitized).toContain('<ol>');
      expect(sanitized).toContain('Regar logo após o plantio');
      expect(sanitized).toContain('href="https://veridiasaber.com.br/guia"');
      expect(sanitized).toContain('target="_blank"');
      expect(sanitized).toContain('rel="noopener noreferrer"');
    });
  });
});
