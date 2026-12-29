import { supabase } from '../lib/supabase';
import {
    firstOrSelf,
    type Tables,
    type TablesInsert,
    type TablesUpdate,
} from '../types/db';
import { deleteImageVariants } from '../utils/storage';
import { fetchProfileNames } from './profileNames';

export type BiomaRow = Tables<'biomas_vizinhanca'>;
export type BiomaInsert = TablesInsert<'biomas_vizinhanca'>;
export type BiomaUpdate = TablesUpdate<'biomas_vizinhanca'>;

export type BiomaEspecieRow = Tables<'bioma_especies'>;
export type BiomaEspecieInsert = TablesInsert<'bioma_especies'>;
export type BiomaEspecieUpdate = TablesUpdate<'bioma_especies'>;

export type EstadoRow = Tables<'estados'>;
export type MunicipioRow = Tables<'municipios'>;

export type SolicitacaoColaboradorRow = Tables<'solicitacoes_colaborador'>;
export type SolicitacaoColaboradorInsert = TablesInsert<'solicitacoes_colaborador'>;

export type PlantioVizinhancaRow = Tables<'plantios_vizinhanca'>;
export type PlantioVizinhancaInsert = TablesInsert<'plantios_vizinhanca'>;
export type PlantioVizinhancaUpdate = TablesUpdate<'plantios_vizinhanca'>;

export type PlantioImagemRow = Tables<'plantios_vizinhanca_imagens'>;
export type PlantioImagemInsert = TablesInsert<'plantios_vizinhanca_imagens'>;

export interface CatalogSpeciesImage {
    id?: string;
    url_imagem: string;
    url_thumbnail: string | null;
    url_micro: string | null;
}

export interface CatalogSpeciesItem {
    id: string;
    nome_cientifico: string;
    nome_popular: string | null;
    familia: {
        id: string;
        familia_nome: string;
    } | null;
    imagens: CatalogSpeciesImage[];
}

export interface BiomaWithSpeciesCount extends BiomaRow {
    bioma_especies: { id: number }[];
    species_count: number;
}

export interface BiomaEspecieWithDetails extends BiomaEspecieRow {
    especie: CatalogSpeciesItem | null;
}

export interface BiomaDetail extends BiomaRow {
    bioma_especies: BiomaEspecieWithDetails[];
}

export interface SolicitacaoColaboradorDetail extends SolicitacaoColaboradorRow {
    estados: Pick<EstadoRow, 'id' | 'nome' | 'uf'> | null;
    municipios: Pick<MunicipioRow, 'id' | 'nome'> | null;
    user_name: string | null;
    analisado_por_name: string | null;
}

export interface PlantioVizinhancaDetail extends PlantioVizinhancaRow {
    biomas_vizinhanca: Pick<BiomaRow, 'id' | 'nome' | 'slug'> | null;
    especie: {
        id: string;
        nome_cientifico: string;
        nome_popular: string | null;
    } | null;
    estados: Pick<EstadoRow, 'id' | 'nome' | 'uf'> | null;
    municipios: Pick<MunicipioRow, 'id' | 'nome'> | null;
    plantios_vizinhanca_imagens: PlantioImagemRow[];
    created_by_name: string | null;
}

export interface UpsertBiomaEspecieInput {
    id?: number;
    bioma_id: number;
    especie_id: string;
    porte?: string | null;
    tipo_raiz?: string | null;
    adequada_calcada?: boolean;
    adequada_sob_fiacao?: boolean;
    distancia_minima_poste?: string | null;
    recomendacao_plantio?: string | null;
    ordem?: number;
}

export interface ListPlantiosFilters {
    status?: string;
    createdBy?: string;
    biomaId?: number;
    estadoId?: number;
    municipioId?: number;
    includeCreatorNames?: boolean;
}

const BIOMA_ESPECIES_DETAIL_SELECT = `
    id,
    bioma_id,
    especie_id,
    porte,
    tipo_raiz,
    adequada_calcada,
    adequada_sob_fiacao,
    distancia_minima_poste,
    recomendacao_plantio,
    ordem,
    created_at,
    especie:especie_id(
        id,
        nome_cientifico,
        nome_popular,
        familia:familia_id(id, familia_nome),
        imagens(id, url_imagem, url_thumbnail, url_micro)
    )
`;

const CATALOG_SPECIES_SELECT = `
    id,
    nome_cientifico,
    nome_popular,
    familia:familia_id(id, familia_nome),
    imagens(id, url_imagem, url_thumbnail, url_micro)
`;

type RawCatalogSpecies = {
    id: string;
    nome_cientifico: string;
    nome_popular: string | null;
    familia: { id: string; familia_nome: string } | { id: string; familia_nome: string }[] | null;
    imagens: CatalogSpeciesImage[] | null;
};

type RawBiomaEspecie = BiomaEspecieRow & {
    especie: RawCatalogSpecies | RawCatalogSpecies[] | null;
};

function mapCatalogSpecies(raw: RawCatalogSpecies): CatalogSpeciesItem {
    return {
        id: raw.id,
        nome_cientifico: raw.nome_cientifico,
        nome_popular: raw.nome_popular,
        familia: firstOrSelf(raw.familia),
        imagens: raw.imagens ?? [],
    };
}

function mapBiomaEspecie(raw: RawBiomaEspecie): BiomaEspecieWithDetails {
    const especieRaw = firstOrSelf(raw.especie);
    return {
        id: raw.id,
        bioma_id: raw.bioma_id,
        especie_id: raw.especie_id,
        porte: raw.porte,
        tipo_raiz: raw.tipo_raiz,
        adequada_calcada: raw.adequada_calcada,
        adequada_sob_fiacao: raw.adequada_sob_fiacao,
        distancia_minima_poste: raw.distancia_minima_poste,
        recomendacao_plantio: raw.recomendacao_plantio,
        ordem: raw.ordem,
        created_at: raw.created_at,
        especie: especieRaw ? mapCatalogSpecies(especieRaw) : null,
    };
}

export const vizinhancaRepo = {
    // -------------------------------------------------------------------------
    // Biomas
    // -------------------------------------------------------------------------

    async listBiomas(onlyPublished = false): Promise<BiomaWithSpeciesCount[]> {
        let query = supabase
            .from('biomas_vizinhanca')
            .select('*, bioma_especies(id)')
            .order('ordem', { ascending: true })
            .order('nome', { ascending: true });

        if (onlyPublished) {
            query = query.eq('publicado', true);
        }

        const { data, error } = await query;
        if (error) throw error;

        return (data ?? []).map((item) => {
            const especiesList = Array.isArray(item.bioma_especies) ? item.bioma_especies : [];
            return {
                ...item,
                bioma_especies: especiesList,
                species_count: especiesList.length,
            };
        });
    },

    async getBiomaById(id: number): Promise<BiomaDetail> {
        const { data, error } = await supabase
            .from('biomas_vizinhanca')
            .select(`*, bioma_especies(${BIOMA_ESPECIES_DETAIL_SELECT})`)
            .eq('id', id)
            .single();

        if (error) throw error;

        const especiesRaw = Array.isArray(data.bioma_especies)
            ? (data.bioma_especies as RawBiomaEspecie[])
            : [];

        return {
            ...data,
            bioma_especies: especiesRaw
                .map(mapBiomaEspecie)
                .sort((a, b) => a.ordem - b.ordem),
        };
    },

    async getBiomaBySlug(slug: string): Promise<BiomaDetail> {
        const { data, error } = await supabase
            .from('biomas_vizinhanca')
            .select(`*, bioma_especies(${BIOMA_ESPECIES_DETAIL_SELECT})`)
            .eq('slug', slug)
            .single();

        if (error) throw error;

        const especiesRaw = Array.isArray(data.bioma_especies)
            ? (data.bioma_especies as RawBiomaEspecie[])
            : [];

        return {
            ...data,
            bioma_especies: especiesRaw
                .map(mapBiomaEspecie)
                .sort((a, b) => a.ordem - b.ordem),
        };
    },

    async createBioma(input: BiomaInsert): Promise<BiomaRow> {
        const { data, error } = await supabase
            .from('biomas_vizinhanca')
            .insert(input)
            .select('*')
            .single();

        if (error) throw error;
        return data;
    },

    async updateBioma(id: number, input: BiomaUpdate): Promise<BiomaRow> {
        const { data, error } = await supabase
            .from('biomas_vizinhanca')
            .update({
                ...input,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id)
            .select('*')
            .single();

        if (error) throw error;
        return data;
    },

    /**
     * Exclui um bioma removendo primeiro a imagem de capa do storage.
     * Se a remocao do storage falhar, aborta antes de remover do banco.
     */
    async deleteBioma(id: number, imagemCapa?: string | null): Promise<void> {
        let coverUrl = imagemCapa;
        if (coverUrl === undefined) {
            const { data: existing, error: fetchError } = await supabase
                .from('biomas_vizinhanca')
                .select('imagem_capa')
                .eq('id', id)
                .single();
            if (fetchError) throw fetchError;
            coverUrl = existing?.imagem_capa ?? null;
        }

        if (coverUrl) {
            await deleteImageVariants([coverUrl]);
        }

        const { error } = await supabase
            .from('biomas_vizinhanca')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    // -------------------------------------------------------------------------
    // Especies por Bioma
    // -------------------------------------------------------------------------

    async listBiomaEspecies(biomaId: number): Promise<BiomaEspecieWithDetails[]> {
        const { data, error } = await supabase
            .from('bioma_especies')
            .select(BIOMA_ESPECIES_DETAIL_SELECT)
            .eq('bioma_id', biomaId)
            .order('ordem', { ascending: true })
            .order('id', { ascending: true });

        if (error) throw error;

        return ((data ?? []) as RawBiomaEspecie[]).map(mapBiomaEspecie);
    },

    async upsertBiomaEspecie(input: UpsertBiomaEspecieInput): Promise<BiomaEspecieRow> {
        const payload: BiomaEspecieInsert = {
            bioma_id: input.bioma_id,
            especie_id: input.especie_id,
            porte: input.porte ?? null,
            tipo_raiz: input.tipo_raiz ?? null,
            adequada_calcada: input.adequada_calcada ?? false,
            adequada_sob_fiacao: input.adequada_sob_fiacao ?? false,
            distancia_minima_poste: input.distancia_minima_poste ?? null,
            recomendacao_plantio: input.recomendacao_plantio ?? null,
            ordem: input.ordem ?? 0,
        };

        if (input.id !== undefined) {
            const updatePayload: BiomaEspecieUpdate = {
                porte: payload.porte,
                tipo_raiz: payload.tipo_raiz,
                adequada_calcada: payload.adequada_calcada,
                adequada_sob_fiacao: payload.adequada_sob_fiacao,
                distancia_minima_poste: payload.distancia_minima_poste,
                recomendacao_plantio: payload.recomendacao_plantio,
                ordem: payload.ordem,
            };
            const { data, error } = await supabase
                .from('bioma_especies')
                .update(updatePayload)
                .eq('id', input.id)
                .select('*')
                .single();

            if (error) throw error;
            return data;
        }

        const { data: existing, error: existingError } = await supabase
            .from('bioma_especies')
            .select('id')
            .eq('bioma_id', input.bioma_id)
            .eq('especie_id', input.especie_id)
            .maybeSingle();

        if (existingError) throw existingError;

        if (existing) {
            const { data, error } = await supabase
                .from('bioma_especies')
                .update(payload)
                .eq('id', existing.id)
                .select('*')
                .single();

            if (error) throw error;
            return data;
        }

        const { data, error } = await supabase
            .from('bioma_especies')
            .insert(payload)
            .select('*')
            .single();

        if (error) throw error;
        return data;
    },

    async deleteBiomaEspecie(id: number): Promise<void> {
        const { error } = await supabase
            .from('bioma_especies')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    async searchCatalogSpecies(term: string, limit = 20): Promise<CatalogSpeciesItem[]> {
        const cleaned = term.trim();

        if (!cleaned) {
            const { data, error } = await supabase
                .from('especie')
                .select(CATALOG_SPECIES_SELECT)
                .order('nome_cientifico', { ascending: true })
                .limit(limit);

            if (error) throw error;
            return ((data ?? []) as RawCatalogSpecies[]).map(mapCatalogSpecies);
        }

        const pattern = `%${cleaned}%`;
        const [byScientific, byPopular] = await Promise.all([
            supabase
                .from('especie')
                .select(CATALOG_SPECIES_SELECT)
                .ilike('nome_cientifico', pattern)
                .order('nome_cientifico', { ascending: true })
                .limit(limit),
            supabase
                .from('especie')
                .select(CATALOG_SPECIES_SELECT)
                .ilike('nome_popular', pattern)
                .order('nome_cientifico', { ascending: true })
                .limit(limit),
        ]);

        if (byScientific.error) throw byScientific.error;
        if (byPopular.error) throw byPopular.error;

        const merged = new Map<string, CatalogSpeciesItem>();
        for (const item of (byScientific.data ?? []) as RawCatalogSpecies[]) {
            merged.set(item.id, mapCatalogSpecies(item));
        }
        for (const item of (byPopular.data ?? []) as RawCatalogSpecies[]) {
            if (!merged.has(item.id)) {
                merged.set(item.id, mapCatalogSpecies(item));
            }
        }

        return Array.from(merged.values()).slice(0, limit);
    },

    async countCatalogSpecies(): Promise<number> {
        const { count, error } = await supabase
            .from('especie')
            .select('*', { count: 'exact', head: true });

        if (error) throw error;
        return count ?? 0;
    },

    // -------------------------------------------------------------------------
    // Localizacao (Estados e Municipios)
    // -------------------------------------------------------------------------

    async listEstados(): Promise<EstadoRow[]> {
        const { data, error } = await supabase
            .from('estados')
            .select('id, nome, uf')
            .order('nome', { ascending: true });

        if (error) throw error;
        return data ?? [];
    },

    async listMunicipiosByEstado(estadoId: number): Promise<MunicipioRow[]> {
        const { data, error } = await supabase
            .from('municipios')
            .select('id, estado_id, nome')
            .eq('estado_id', estadoId)
            .order('nome', { ascending: true });

        if (error) throw error;
        return data ?? [];
    },

    // -------------------------------------------------------------------------
    // Solicitacoes de Colaborador
    // -------------------------------------------------------------------------

    async listSolicitacoes(status?: string): Promise<SolicitacaoColaboradorDetail[]> {
        let query = supabase
            .from('solicitacoes_colaborador')
            .select('*, estados(id, nome, uf), municipios(id, nome)')
            .order('created_at', { ascending: false });

        if (status) {
            query = query.eq('status', status);
        }

        const { data, error } = await query;
        if (error) throw error;

        const rows = data ?? [];
        const userIds = Array.from(
            new Set(
                rows.flatMap((row) => [row.user_id, row.analisado_por].filter((id): id is string => Boolean(id)))
            )
        );
        const nameMap = userIds.length > 0 ? await fetchProfileNames(userIds) : new Map<string, string>();

        return rows.map((row) => ({
            ...row,
            estados: firstOrSelf(row.estados),
            municipios: firstOrSelf(row.municipios),
            user_name: nameMap.get(row.user_id) ?? null,
            analisado_por_name: row.analisado_por ? (nameMap.get(row.analisado_por) ?? null) : null,
        }));
    },

    async getMySolicitacoes(userId: string): Promise<SolicitacaoColaboradorDetail[]> {
        const { data, error } = await supabase
            .from('solicitacoes_colaborador')
            .select('*, estados(id, nome, uf), municipios(id, nome)')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });

        if (error) throw error;

        return (data ?? []).map((row) => ({
            ...row,
            estados: firstOrSelf(row.estados),
            municipios: firstOrSelf(row.municipios),
            user_name: null,
            analisado_por_name: null,
        }));
    },

    async createSolicitacao(input: SolicitacaoColaboradorInsert): Promise<SolicitacaoColaboradorRow> {
        const { data, error } = await supabase
            .from('solicitacoes_colaborador')
            .insert(input)
            .select('*')
            .single();

        if (error) throw error;
        return data;
    },

    async analisarSolicitacao(params: {
        solicitacaoId: number;
        aprovar: boolean;
        motivoRecusa?: string;
    }) {
        const { data, error } = await supabase.rpc('analisar_solicitacao_colaborador', {
            p_solicitacao_id: params.solicitacaoId,
            p_aprovar: params.aprovar,
            p_motivo_recusa: params.motivoRecusa,
        });

        if (error) throw error;
        return data;
    },

    async countPendingCounts(): Promise<{ solicitacoes: number; plantios: number }> {
        const [solicitacoesRes, plantiosRes] = await Promise.all([
            supabase
                .from('solicitacoes_colaborador')
                .select('*', { count: 'exact', head: true })
                .eq('status', 'pendente'),
            supabase
                .from('plantios_vizinhanca')
                .select('*', { count: 'exact', head: true })
                .eq('status', 'pendente'),
        ]);

        if (solicitacoesRes.error) throw solicitacoesRes.error;
        if (plantiosRes.error) throw plantiosRes.error;

        return {
            solicitacoes: solicitacoesRes.count ?? 0,
            plantios: plantiosRes.count ?? 0,
        };
    },

    // -------------------------------------------------------------------------
    // Plantios Vizinhanca
    // -------------------------------------------------------------------------

    async listPlantios(filters: ListPlantiosFilters = {}): Promise<PlantioVizinhancaDetail[]> {
        let query = supabase
            .from('plantios_vizinhanca')
            .select(`
                *,
                biomas_vizinhanca(id, nome, slug),
                especie:especie_id(id, nome_cientifico, nome_popular),
                estados(id, nome, uf),
                municipios(id, nome),
                plantios_vizinhanca_imagens(id, plantio_id, url_imagem, url_thumbnail, url_micro, tamanho_original, tamanho_thumbnail, tamanho_micro, ordem, created_at)
            `)
            .order('created_at', { ascending: false });

        if (filters.status) {
            query = query.eq('status', filters.status);
        }
        if (filters.createdBy) {
            query = query.eq('created_by', filters.createdBy);
        }
        if (filters.biomaId !== undefined) {
            query = query.eq('bioma_id', filters.biomaId);
        }
        if (filters.estadoId !== undefined) {
            query = query.eq('estado_id', filters.estadoId);
        }
        if (filters.municipioId !== undefined) {
            query = query.eq('municipio_id', filters.municipioId);
        }

        const { data, error } = await query;
        if (error) throw error;

        const rows = data ?? [];
        let nameMap = new Map<string, string>();
        if (filters.includeCreatorNames === true) {
            const creatorIds = Array.from(
                new Set(rows.map((row) => row.created_by).filter((id): id is string => Boolean(id)))
            );
            if (creatorIds.length > 0) {
                nameMap = await fetchProfileNames(creatorIds);
            }
        }

        return rows.map((row) => ({
            ...row,
            biomas_vizinhanca: firstOrSelf(row.biomas_vizinhanca),
            especie: firstOrSelf(row.especie),
            estados: firstOrSelf(row.estados),
            municipios: firstOrSelf(row.municipios),
            plantios_vizinhanca_imagens: Array.isArray(row.plantios_vizinhanca_imagens)
                ? [...row.plantios_vizinhanca_imagens].sort((a, b) => a.ordem - b.ordem)
                : [],
            created_by_name: row.created_by ? (nameMap.get(row.created_by) ?? null) : null,
        }));
    },

    async createPlantio(input: PlantioVizinhancaInsert): Promise<PlantioVizinhancaRow> {
        const { data, error } = await supabase
            .from('plantios_vizinhanca')
            .insert(input)
            .select('*')
            .single();

        if (error) throw error;
        return data;
    },

    async updatePlantio(id: number, input: PlantioVizinhancaUpdate): Promise<PlantioVizinhancaRow> {
        const { data, error } = await supabase
            .from('plantios_vizinhanca')
            .update({
                ...input,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id)
            .select('*')
            .single();

        if (error) throw error;
        return data;
    },

    async deletePlantio(id: number): Promise<void> {
        const { data: images, error: imagesError } = await supabase
            .from('plantios_vizinhanca_imagens')
            .select('url_imagem, url_thumbnail, url_micro')
            .eq('plantio_id', id);

        if (imagesError) throw imagesError;

        const urlsToDelete = (images ?? []).flatMap((img) => [
            img.url_imagem,
            img.url_thumbnail,
            img.url_micro,
        ]);

        if (urlsToDelete.length > 0) {
            await deleteImageVariants(urlsToDelete);
        }

        const { error } = await supabase
            .from('plantios_vizinhanca')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    async moderarPlantio(params: {
        plantioId: number;
        status: string;
        motivoRejeicao?: string;
    }) {
        const { data, error } = await supabase.rpc('moderar_plantio_vizinhanca', {
            p_plantio_id: params.plantioId,
            p_status: params.status,
            p_motivo_rejeicao: params.motivoRejeicao,
        });

        if (error) throw error;
        return data;
    },

    async addPlantioImagem(input: PlantioImagemInsert): Promise<PlantioImagemRow> {
        const { data, error } = await supabase
            .from('plantios_vizinhanca_imagens')
            .insert(input)
            .select('*')
            .single();

        if (error) throw error;
        return data;
    },

    async deletePlantioImagem(id: string): Promise<void> {
        const { data: img, error: fetchError } = await supabase
            .from('plantios_vizinhanca_imagens')
            .select('url_imagem, url_thumbnail, url_micro')
            .eq('id', id)
            .single();

        if (fetchError) throw fetchError;

        await deleteImageVariants([img.url_imagem, img.url_thumbnail, img.url_micro]);

        const { error } = await supabase
            .from('plantios_vizinhanca_imagens')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },
};
