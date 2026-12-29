import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Navigate, useNavigate } from 'react-router-dom';
import {
    BookOpen,
    Calendar,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    Clock,
    Download,
    Eye,
    Filter,
    Image as ImageIcon,
    Loader2,
    Map as MapIcon,
    MapPin,
    RefreshCw,
    RotateCcw,
    Sprout,
    Table2,
    Trash2,
    TreePine,
    User,
    UserCheck,
    X,
    XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/authContext';
import { useToast } from '../../hooks/useToast';
import { downloadCSV } from '../../utils/csvGenerator';
import { StatCard } from '../../components/Dashboard/StatCard';
import { ConfirmDeleteModal } from '../../components/Modals/ConfirmDeleteModal';
import { ReforestationMap } from '../../components/Maps/ReforestationMap';
import {
    vizinhancaRepo,
    type BiomaWithSpeciesCount,
    type EstadoRow,
    type MunicipioRow,
    type PlantioImagemRow,
    type PlantioVizinhancaDetail,
} from '../../services/vizinhancaRepo';

type ActiveTab = 'moderacao' | 'regioes' | 'mapa';
type StatusFilter = 'todos' | 'pendente' | 'aprovado' | 'rejeitado';

interface LightboxState {
    images: PlantioImagemRow[];
    index: number;
    title: string;
}

interface BairroSummary {
    bairro: string;
    aprovados: number;
    pendentes: number;
    rejeitados: number;
    total: number;
}

interface MunicipioSummary {
    municipioId: number;
    municipioNome: string;
    aprovados: number;
    pendentes: number;
    rejeitados: number;
    total: number;
    bairros: BairroSummary[];
}

interface EstadoSummary {
    estadoId: number;
    estadoNome: string;
    estadoUf: string;
    aprovados: number;
    pendentes: number;
    rejeitados: number;
    total: number;
    municipios: MunicipioSummary[];
}

function formatDateBR(dateStr: string | null | undefined): string {
    if (!dateStr) return 'Não informada';
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00` : dateStr;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('pt-BR');
}

function getPlantioStatusBadge(status: string): { label: string; className: string } {
    switch (status) {
        case 'aprovado':
            return {
                label: 'Aprovado',
                className: 'bg-emerald-100 text-emerald-800',
            };
        case 'rejeitado':
            return {
                label: 'Rejeitado',
                className: 'bg-red-100 text-red-800',
            };
        default:
            return {
                label: 'Pendente',
                className: 'bg-amber-100 text-amber-800',
            };
    }
}

export default function VizinhancaPainel() {
    const navigate = useNavigate();
    const { profile } = useAuth();
    const { showToast } = useToast();

    const isGlobalAdmin =
        profile?.role === 'Curador Mestre' || profile?.role === 'Coordenador Científico';

    const [activeTab, setActiveTab] = useState<ActiveTab>('moderacao');
    const [plantios, setPlantios] = useState<PlantioVizinhancaDetail[]>([]);
    const [biomas, setBiomas] = useState<BiomaWithSpeciesCount[]>([]);
    const [estados, setEstados] = useState<EstadoRow[]>([]);
    const [municipios, setMunicipios] = useState<MunicipioRow[]>([]);
    const [pendingCounts, setPendingCounts] = useState<{ solicitacoes: number; plantios: number }>({
        solicitacoes: 0,
        plantios: 0,
    });
    const [loading, setLoading] = useState(true);
    const [loadingMunicipios, setLoadingMunicipios] = useState(false);

    // Filtros em cascata
    const [selectedEstadoId, setSelectedEstadoId] = useState<string>('');
    const [selectedMunicipioId, setSelectedMunicipioId] = useState<string>('');
    const [selectedBairro, setSelectedBairro] = useState<string>('');
    const [selectedBiomaId, setSelectedBiomaId] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
    const [includeRejectedInQueue, setIncludeRejectedInQueue] = useState(false);

    // Ações e modais
    const [moderatingId, setModeratingId] = useState<number | null>(null);
    const [rejectTarget, setRejectTarget] = useState<PlantioVizinhancaDetail | null>(null);
    const [motivoRejeicao, setMotivoRejeicao] = useState('');
    const [submittingReject, setSubmittingReject] = useState(false);

    const [deleteTarget, setDeleteTarget] = useState<PlantioVizinhancaDetail | null>(null);
    const [deleting, setDeleting] = useState(false);

    const [detailPlantio, setDetailPlantio] = useState<PlantioVizinhancaDetail | null>(null);
    const [lightbox, setLightbox] = useState<LightboxState | null>(null);

    const loadAllData = useCallback(async () => {
        setLoading(true);
        try {
            const [plantiosData, biomasData, estadosData, countsData] = await Promise.all([
                vizinhancaRepo.listPlantios({ includeCreatorNames: true }),
                vizinhancaRepo.listBiomas(false),
                vizinhancaRepo.listEstados(),
                vizinhancaRepo.countPendingCounts(),
            ]);
            setPlantios(plantiosData);
            setBiomas(biomasData);
            setEstados(estadosData);
            setPendingCounts(countsData);
        } catch (err) {
            console.error('Erro ao carregar dados do Painel Vizinhança Verde:', err);
            showToast('Erro ao carregar dados do Painel Vizinhança Verde.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        if (isGlobalAdmin) {
            void loadAllData();
        }
    }, [isGlobalAdmin, loadAllData]);

    useEffect(() => {
        if (!selectedEstadoId) {
            setMunicipios([]);
            return;
        }
        let cancelled = false;
        const loadMunicipios = async () => {
            setLoadingMunicipios(true);
            try {
                const list = await vizinhancaRepo.listMunicipiosByEstado(Number(selectedEstadoId));
                if (!cancelled) {
                    setMunicipios(list);
                }
            } catch (err) {
                console.error('Erro ao carregar municípios:', err);
                if (!cancelled) {
                    showToast('Erro ao carregar municípios do estado selecionado.', 'error');
                }
            } finally {
                if (!cancelled) {
                    setLoadingMunicipios(false);
                }
            }
        };
        void loadMunicipios();
        return () => {
            cancelled = true;
        };
    }, [selectedEstadoId, showToast]);

    // Contagens auxiliares para selects
    const countsByEstado = useMemo(() => {
        const map = new Map<number, number>();
        for (const p of plantios) {
            map.set(p.estado_id, (map.get(p.estado_id) ?? 0) + 1);
        }
        return map;
    }, [plantios]);

    const countsByMunicipio = useMemo(() => {
        const map = new Map<number, number>();
        for (const p of plantios) {
            if (selectedEstadoId && p.estado_id !== Number(selectedEstadoId)) continue;
            map.set(p.municipio_id, (map.get(p.municipio_id) ?? 0) + 1);
        }
        return map;
    }, [plantios, selectedEstadoId]);

    // Bairros disponíveis dinamicamente a partir do estado e município selecionados
    const availableBairros = useMemo(() => {
        const bairroMap = new Map<string, { label: string; count: number }>();
        for (const p of plantios) {
            if (selectedEstadoId && p.estado_id !== Number(selectedEstadoId)) continue;
            if (selectedMunicipioId && p.municipio_id !== Number(selectedMunicipioId)) continue;
            const trimmed = p.bairro.trim();
            if (!trimmed) continue;
            const key = trimmed.toLowerCase();
            const existing = bairroMap.get(key);
            if (existing) {
                existing.count += 1;
            } else {
                bairroMap.set(key, { label: trimmed, count: 1 });
            }
        }
        return Array.from(bairroMap.entries())
            .map(([key, info]) => ({ key, ...info }))
            .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
    }, [plantios, selectedEstadoId, selectedMunicipioId]);

    // Lista filtrada por geografia + bioma (sem filtro de status)
    const geoAndBiomeFiltered = useMemo(() => {
        return plantios.filter((p) => {
            if (selectedEstadoId && p.estado_id !== Number(selectedEstadoId)) return false;
            if (selectedMunicipioId && p.municipio_id !== Number(selectedMunicipioId)) return false;
            if (selectedBairro && p.bairro.trim().toLowerCase() !== selectedBairro) return false;
            if (selectedBiomaId && p.bioma_id !== Number(selectedBiomaId)) return false;
            return true;
        });
    }, [plantios, selectedEstadoId, selectedMunicipioId, selectedBairro, selectedBiomaId]);

    // Lista final filtrada para Regiões e Mapa
    const filteredPlantios = useMemo(() => {
        if (statusFilter === 'todos') return geoAndBiomeFiltered;
        return geoAndBiomeFiltered.filter((p) => p.status === statusFilter);
    }, [geoAndBiomeFiltered, statusFilter]);

    // Lista para a Fila de Moderação
    const moderationQueue = useMemo(() => {
        if (statusFilter === 'aprovado') return [];
        if (statusFilter === 'rejeitado') {
            return geoAndBiomeFiltered.filter((p) => p.status === 'rejeitado');
        }
        if (includeRejectedInQueue) {
            return geoAndBiomeFiltered.filter(
                (p) => p.status === 'pendente' || p.status === 'rejeitado'
            );
        }
        return geoAndBiomeFiltered.filter((p) => p.status === 'pendente');
    }, [geoAndBiomeFiltered, statusFilter, includeRejectedInQueue]);

    // KPIs globais
    const kpis = useMemo(() => {
        let aprovados = 0;
        let pendentes = 0;
        const municipiosAtendidosSet = new Set<number>();

        for (const p of plantios) {
            if (p.status === 'aprovado') {
                aprovados += 1;
                municipiosAtendidosSet.add(p.municipio_id);
            } else if (p.status === 'pendente') {
                pendentes += 1;
            }
        }

        return {
            aprovados,
            pendentes: Math.max(pendentes, pendingCounts.plantios),
            municipiosAtendidos: municipiosAtendidosSet.size,
            solicitacoesPendentes: pendingCounts.solicitacoes,
        };
    }, [plantios, pendingCounts]);

    // Agrupamento geográfico: Estado -> Município -> Bairro
    const regionalSummary = useMemo<EstadoSummary[]>(() => {
        const estadoMap = new Map<
            number,
            {
                estadoId: number;
                estadoNome: string;
                estadoUf: string;
                aprovados: number;
                pendentes: number;
                rejeitados: number;
                total: number;
                municipios: Map<
                    number,
                    {
                        municipioId: number;
                        municipioNome: string;
                        aprovados: number;
                        pendentes: number;
                        rejeitados: number;
                        total: number;
                        bairros: Map<string, BairroSummary>;
                    }
                >;
            }
        >();

        for (const p of filteredPlantios) {
            let estadoEntry = estadoMap.get(p.estado_id);
            if (!estadoEntry) {
                estadoEntry = {
                    estadoId: p.estado_id,
                    estadoNome: p.estados?.nome || 'Estado não informado',
                    estadoUf: p.estados?.uf || '--',
                    aprovados: 0,
                    pendentes: 0,
                    rejeitados: 0,
                    total: 0,
                    municipios: new Map(),
                };
                estadoMap.set(p.estado_id, estadoEntry);
            }

            estadoEntry.total += 1;
            if (p.status === 'aprovado') estadoEntry.aprovados += 1;
            else if (p.status === 'rejeitado') estadoEntry.rejeitados += 1;
            else estadoEntry.pendentes += 1;

            let munEntry = estadoEntry.municipios.get(p.municipio_id);
            if (!munEntry) {
                munEntry = {
                    municipioId: p.municipio_id,
                    municipioNome: p.municipios?.nome || 'Município não informado',
                    aprovados: 0,
                    pendentes: 0,
                    rejeitados: 0,
                    total: 0,
                    bairros: new Map(),
                };
                estadoEntry.municipios.set(p.municipio_id, munEntry);
            }

            munEntry.total += 1;
            if (p.status === 'aprovado') munEntry.aprovados += 1;
            else if (p.status === 'rejeitado') munEntry.rejeitados += 1;
            else munEntry.pendentes += 1;

            const bairroLabel = p.bairro.trim() || 'Não informado';
            const bairroKey = bairroLabel.toLowerCase();
            let bairroEntry = munEntry.bairros.get(bairroKey);
            if (!bairroEntry) {
                bairroEntry = {
                    bairro: bairroLabel,
                    aprovados: 0,
                    pendentes: 0,
                    rejeitados: 0,
                    total: 0,
                };
                munEntry.bairros.set(bairroKey, bairroEntry);
            }

            bairroEntry.total += 1;
            if (p.status === 'aprovado') bairroEntry.aprovados += 1;
            else if (p.status === 'rejeitado') bairroEntry.rejeitados += 1;
            else bairroEntry.pendentes += 1;
        }

        return Array.from(estadoMap.values())
            .map((e) => ({
                estadoId: e.estadoId,
                estadoNome: e.estadoNome,
                estadoUf: e.estadoUf,
                aprovados: e.aprovados,
                pendentes: e.pendentes,
                rejeitados: e.rejeitados,
                total: e.total,
                municipios: Array.from(e.municipios.values())
                    .map((m) => ({
                        municipioId: m.municipioId,
                        municipioNome: m.municipioNome,
                        aprovados: m.aprovados,
                        pendentes: m.pendentes,
                        rejeitados: m.rejeitados,
                        total: m.total,
                        bairros: Array.from(m.bairros.values()).sort((a, b) =>
                            a.bairro.localeCompare(b.bairro, 'pt-BR')
                        ),
                    }))
                    .sort((a, b) => a.municipioNome.localeCompare(b.municipioNome, 'pt-BR')),
            }))
            .sort((a, b) => a.estadoNome.localeCompare(b.estadoNome, 'pt-BR'));
    }, [filteredPlantios]);

    const hasActiveFilters = Boolean(
        selectedEstadoId ||
            selectedMunicipioId ||
            selectedBairro ||
            selectedBiomaId ||
            statusFilter !== 'todos'
    );

    const clearFilters = () => {
        setSelectedEstadoId('');
        setSelectedMunicipioId('');
        setSelectedBairro('');
        setSelectedBiomaId('');
        setStatusFilter('todos');
    };

    const handleEstadoChange = (value: string) => {
        setSelectedEstadoId(value);
        setSelectedMunicipioId('');
        setSelectedBairro('');
    };

    const handleMunicipioChange = (value: string) => {
        setSelectedMunicipioId(value);
        setSelectedBairro('');
    };

    const handleSelectRegionFilter = (
        estadoId: number,
        municipioId?: number,
        bairro?: string
    ) => {
        setSelectedEstadoId(String(estadoId));
        setSelectedMunicipioId(municipioId !== undefined ? String(municipioId) : '');
        setSelectedBairro(bairro ? bairro.trim().toLowerCase() : '');
    };

    const handleApprovePlantio = async (plantio: PlantioVizinhancaDetail) => {
        setModeratingId(plantio.id);
        try {
            await vizinhancaRepo.moderarPlantio({
                plantioId: plantio.id,
                status: 'aprovado',
            });
            showToast('Plantio aprovado e publicado no mapa.', 'success');
            if (detailPlantio?.id === plantio.id) {
                setDetailPlantio(null);
            }
            await loadAllData();
        } catch (err) {
            console.error('Erro ao aprovar plantio:', err);
            const message = err instanceof Error ? err.message : 'Erro ao aprovar plantio.';
            showToast(message, 'error');
        } finally {
            setModeratingId(null);
        }
    };

    const handleConfirmRejectPlantio = async () => {
        if (!rejectTarget) return;
        const trimmedReason = motivoRejeicao.trim();
        if (!trimmedReason) {
            showToast('Informe o motivo da rejeição para orientar o colaborador.', 'warning');
            return;
        }

        setSubmittingReject(true);
        try {
            await vizinhancaRepo.moderarPlantio({
                plantioId: rejectTarget.id,
                status: 'rejeitado',
                motivoRejeicao: trimmedReason,
            });
            showToast('Plantio rejeitado com sucesso.', 'success');
            if (detailPlantio?.id === rejectTarget.id) {
                setDetailPlantio(null);
            }
            setRejectTarget(null);
            setMotivoRejeicao('');
            await loadAllData();
        } catch (err) {
            console.error('Erro ao rejeitar plantio:', err);
            const message = err instanceof Error ? err.message : 'Erro ao rejeitar plantio.';
            showToast(message, 'error');
        } finally {
            setSubmittingReject(false);
        }
    };

    const handleConfirmDeletePlantio = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await vizinhancaRepo.deletePlantio(deleteTarget.id);
            showToast('Plantio excluído com sucesso.', 'success');
            if (detailPlantio?.id === deleteTarget.id) {
                setDetailPlantio(null);
            }
            setDeleteTarget(null);
            await loadAllData();
        } catch (err) {
            console.error('Erro ao excluir plantio:', err);
            const message = err instanceof Error ? err.message : 'Erro ao excluir plantio.';
            showToast(message, 'error');
        } finally {
            setDeleting(false);
        }
    };

    const handleExportCSV = () => {
        if (filteredPlantios.length === 0) {
            showToast('Nenhum plantio para exportar com os filtros atuais.', 'info');
            return;
        }

        const rows = filteredPlantios.map((p) => ({
            ID: p.id,
            Especie_Cientifica: p.especie?.nome_cientifico ?? '',
            Nome_Popular: p.especie?.nome_popular ?? '',
            Bioma: p.biomas_vizinhanca?.nome ?? '',
            Estado: p.estados?.nome ?? '',
            UF: p.estados?.uf ?? '',
            Municipio: p.municipios?.nome ?? '',
            Bairro: p.bairro,
            Latitude: p.latitude,
            Longitude: p.longitude,
            Data_Plantio: p.data_plantio,
            Status: p.status,
            Autor: p.created_by_name ?? '',
            Observacoes: p.observacoes ?? '',
            Motivo_Rejeicao: p.motivo_rejeicao ?? '',
            Criado_Em: p.created_at,
        }));

        const today = new Date().toISOString().slice(0, 10);
        downloadCSV(rows, `vizinhanca-verde-plantios-${today}.csv`);
        showToast('Arquivo CSV exportado com sucesso.', 'success');
    };

    const openLightbox = (images: PlantioImagemRow[], index: number, title: string) => {
        if (images.length === 0) return;
        setLightbox({ images, index, title });
    };

    if (profile && !isGlobalAdmin) {
        return <Navigate to="/unauthorized" replace />;
    }

    return (
        <div className="space-y-6 animate-fade-in-up">
            {/* Cabeçalho */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <TreePine className="text-forest-600" size={24} />
                        Vizinhança Verde: Painel de Reflorestamento
                    </h1>
                    <p className="text-gray-500">
                        Modere novos registros de plantio, analise a distribuição por estado, município e bairro e explore o mapa.
                    </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={() => void loadAllData()}
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                        Atualizar
                    </button>

                    <button
                        type="button"
                        onClick={() => navigate('/conteudo/vizinhanca-verde')}
                        className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
                    >
                        <BookOpen size={16} />
                        Gerenciar Biomas
                    </button>

                    <button
                        type="button"
                        onClick={() => navigate('/vizinhanca-verde/solicitacoes')}
                        className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
                    >
                        <UserCheck size={16} />
                        <span>Solicitações</span>
                        {pendingCounts.solicitacoes > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                                {pendingCounts.solicitacoes}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* 4 KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
                <StatCard
                    title="Plantios Aprovados"
                    value={kpis.aprovados}
                    icon={CheckCircle2}
                    color="emerald"
                    loading={loading}
                />
                <StatCard
                    title="Pendentes de Moderação"
                    value={kpis.pendentes}
                    icon={Clock}
                    color="amber"
                    loading={loading}
                    onClick={() => setActiveTab('moderacao')}
                />
                <StatCard
                    title="Municípios Atendidos"
                    value={kpis.municipiosAtendidos}
                    icon={MapPin}
                    color="blue"
                    loading={loading}
                />
                <StatCard
                    title="Solicitações Pendentes"
                    value={kpis.solicitacoesPendentes}
                    icon={UserCheck}
                    color="purple"
                    loading={loading}
                    onClick={() => navigate('/vizinhanca-verde/solicitacoes')}
                />
            </div>

            {/* Barra de filtros geográficos em cascata */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                        <Filter size={16} className="text-forest-600" />
                        <span>Filtros Geográficos e de Moderação</span>
                        <span className="text-xs font-normal text-gray-500">
                            ({filteredPlantios.length} registro{filteredPlantios.length === 1 ? '' : 's'})
                        </span>
                    </div>

                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                        >
                            <RotateCcw size={13} />
                            Limpar filtros
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {/* Estado */}
                    <div>
                        <label
                            htmlFor="filtro-estado"
                            className="block text-xs font-medium text-gray-700 mb-1"
                        >
                            Estado
                        </label>
                        <select
                            id="filtro-estado"
                            value={selectedEstadoId}
                            onChange={(e) => handleEstadoChange(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                        >
                            <option value="">Todos os estados</option>
                            {estados.map((est) => {
                                const count = countsByEstado.get(est.id) ?? 0;
                                return (
                                    <option key={est.id} value={String(est.id)}>
                                        {est.nome} ({est.uf}){count > 0 ? ` - ${count}` : ''}
                                    </option>
                                );
                            })}
                        </select>
                    </div>

                    {/* Município */}
                    <div>
                        <label
                            htmlFor="filtro-municipio"
                            className="block text-xs font-medium text-gray-700 mb-1"
                        >
                            Município
                        </label>
                        <select
                            id="filtro-municipio"
                            value={selectedMunicipioId}
                            onChange={(e) => handleMunicipioChange(e.target.value)}
                            disabled={!selectedEstadoId || loadingMunicipios}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none disabled:opacity-50 disabled:bg-gray-50"
                        >
                            <option value="">
                                {!selectedEstadoId
                                    ? 'Selecione um estado'
                                    : loadingMunicipios
                                      ? 'Carregando...'
                                      : 'Todos os municípios'}
                            </option>
                            {municipios.map((mun) => {
                                const count = countsByMunicipio.get(mun.id) ?? 0;
                                return (
                                    <option key={mun.id} value={String(mun.id)}>
                                        {mun.nome}
                                        {count > 0 ? ` (${count})` : ''}
                                    </option>
                                );
                            })}
                        </select>
                    </div>

                    {/* Bairro */}
                    <div>
                        <label
                            htmlFor="filtro-bairro"
                            className="block text-xs font-medium text-gray-700 mb-1"
                        >
                            Bairro
                        </label>
                        <select
                            id="filtro-bairro"
                            value={selectedBairro}
                            onChange={(e) => setSelectedBairro(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                        >
                            <option value="">Todos os bairros</option>
                            {availableBairros.map((b) => (
                                <option key={b.key} value={b.key}>
                                    {b.label} ({b.count})
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Bioma */}
                    <div>
                        <label
                            htmlFor="filtro-bioma"
                            className="block text-xs font-medium text-gray-700 mb-1"
                        >
                            Bioma
                        </label>
                        <select
                            id="filtro-bioma"
                            value={selectedBiomaId}
                            onChange={(e) => setSelectedBiomaId(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                        >
                            <option value="">Todos os biomas</option>
                            {biomas.map((b) => (
                                <option key={b.id} value={String(b.id)}>
                                    {b.nome}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Status */}
                    <div>
                        <label
                            htmlFor="filtro-status"
                            className="block text-xs font-medium text-gray-700 mb-1"
                        >
                            Status
                        </label>
                        <select
                            id="filtro-status"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                        >
                            <option value="todos">Todos</option>
                            <option value="pendente">Pendente</option>
                            <option value="aprovado">Aprovado</option>
                            <option value="rejeitado">Rejeitado</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Abas internas */}
            <div className="flex flex-wrap gap-3 border-b border-gray-200 pb-2">
                <button
                    type="button"
                    onClick={() => setActiveTab('moderacao')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                        activeTab === 'moderacao'
                            ? 'bg-forest-100 text-forest-700'
                            : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                    }`}
                >
                    <ClipboardCheck size={16} />
                    <span>Fila de Moderação</span>
                    <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            activeTab === 'moderacao'
                                ? 'bg-white text-forest-700'
                                : 'bg-amber-100 text-amber-800'
                        }`}
                    >
                        {moderationQueue.length}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('regioes')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                        activeTab === 'regioes'
                            ? 'bg-forest-100 text-forest-700'
                            : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                    }`}
                >
                    <Table2 size={16} />
                    <span>Regiões e Plantios</span>
                    <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            activeTab === 'regioes'
                                ? 'bg-white text-forest-700'
                                : 'bg-gray-100 text-gray-600'
                        }`}
                    >
                        {filteredPlantios.length}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('mapa')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                        activeTab === 'mapa'
                            ? 'bg-forest-100 text-forest-700'
                            : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                    }`}
                >
                    <MapIcon size={16} />
                    <span>Mapa de Reflorestamento</span>
                </button>
            </div>

            {/* Conteúdo da Aba 1: Fila de Moderação */}
            {activeTab === 'moderacao' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-gray-100 shadow-sm rounded-xl px-4 py-3">
                        <p className="text-xs text-gray-500">
                            Revise fotos, espécie, localização e coordenadas antes de aprovar os registros para o mapa público.
                        </p>

                        <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-gray-700">
                            <input
                                type="checkbox"
                                checked={includeRejectedInQueue}
                                onChange={(e) => setIncludeRejectedInQueue(e.target.checked)}
                                className="rounded border-gray-300 text-forest-600 focus:ring-forest-500"
                            />
                            <span>Mostrar rejeitados também</span>
                        </label>
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-1 gap-4">
                            {[1, 2].map((idx) => (
                                <div
                                    key={idx}
                                    className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 animate-pulse space-y-4"
                                >
                                    <div className="h-5 w-56 bg-gray-200 rounded" />
                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="h-32 bg-gray-100 rounded-xl" />
                                        <div className="h-32 bg-gray-100 rounded-xl" />
                                        <div className="h-32 bg-gray-100 rounded-xl" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : moderationQueue.length === 0 ? (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center space-y-3">
                            <div className="w-14 h-14 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mx-auto">
                                <CheckCircle2 size={28} />
                            </div>
                            <h2 className="text-lg font-bold text-gray-900">
                                {statusFilter === 'aprovado'
                                    ? 'Filtro de status em "Aprovado"'
                                    : 'Nenhum plantio na fila de moderação'}
                            </h2>
                            <p className="text-sm text-gray-500 max-w-md mx-auto">
                                {statusFilter === 'aprovado'
                                    ? 'A Fila de Moderação exibe registros pendentes ou rejeitados. Altere o status para "Todos" ou "Pendente" para moderar.'
                                    : 'Todos os registros correspondentes aos filtros atuais já foram analisados.'}
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4">
                            {moderationQueue.map((item) => {
                                const badge = getPlantioStatusBadge(item.status);
                                const images = item.plantios_vizinhanca_imagens;
                                const isBusy = moderatingId === item.id;

                                return (
                                    <article
                                        key={item.id}
                                        className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4"
                                    >
                                        {/* Cabeçalho do card */}
                                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                            <div className="space-y-1.5">
                                                <div className="flex flex-wrap items-center gap-2.5">
                                                    <h2 className="text-lg font-bold italic text-gray-900">
                                                        {item.especie?.nome_cientifico ||
                                                            'Espécie não identificada'}
                                                    </h2>
                                                    {item.especie?.nome_popular && (
                                                        <span className="text-sm text-gray-500">
                                                            ({item.especie.nome_popular})
                                                        </span>
                                                    )}
                                                    <span
                                                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.className}`}
                                                    >
                                                        {badge.label}
                                                    </span>
                                                    {item.biomas_vizinhanca?.nome && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-forest-50 text-forest-700">
                                                            <Sprout size={12} />
                                                            {item.biomas_vizinhanca.nome}
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <MapPin size={14} className="text-forest-600" />
                                                        <strong className="text-gray-900">
                                                            {item.bairro}
                                                        </strong>
                                                        {item.municipios?.nome
                                                            ? `, ${item.municipios.nome}`
                                                            : ''}
                                                        {item.estados?.uf ? ` - ${item.estados.uf}` : ''}
                                                        {item.estados?.nome
                                                            ? ` (${item.estados.nome})`
                                                            : ''}
                                                    </span>

                                                    <span className="font-mono text-[11px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md">
                                                        {item.latitude.toFixed(5)},{' '}
                                                        {item.longitude.toFixed(5)}
                                                    </span>

                                                    <span className="inline-flex items-center gap-1.5">
                                                        <Calendar size={14} className="text-forest-600" />
                                                        Plantio em {formatDateBR(item.data_plantio)}
                                                    </span>

                                                    <span className="inline-flex items-center gap-1.5">
                                                        <User size={14} className="text-forest-600" />
                                                        Autor:{' '}
                                                        <strong className="text-gray-900">
                                                            {item.created_by_name || 'Não informado'}
                                                        </strong>
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setRejectTarget(item);
                                                        setMotivoRejeicao(item.motivo_rejeicao ?? '');
                                                    }}
                                                    disabled={isBusy}
                                                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 transition-colors text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
                                                >
                                                    <XCircle size={15} />
                                                    Rejeitar
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => void handleApprovePlantio(item)}
                                                    disabled={isBusy}
                                                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-forest-600 text-white hover:bg-forest-700 transition-colors text-xs font-medium shadow-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                                                >
                                                    {isBusy ? (
                                                        <Loader2 size={15} className="animate-spin" />
                                                    ) : (
                                                        <CheckCircle2 size={15} />
                                                    )}
                                                    Aprovar
                                                </button>
                                            </div>
                                        </div>

                                        {/* Galeria de 1 a 3 fotos */}
                                        {images.length > 0 ? (
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                {images.slice(0, 3).map((img, idx) => (
                                                    <button
                                                        key={img.id}
                                                        type="button"
                                                        onClick={() =>
                                                            openLightbox(
                                                                images,
                                                                idx,
                                                                item.especie?.nome_cientifico ||
                                                                    'Registro de plantio'
                                                            )
                                                        }
                                                        className="group relative h-40 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 text-left focus:outline-none focus:ring-2 focus:ring-forest-500 cursor-pointer"
                                                    >
                                                        <img
                                                            src={img.url_thumbnail || img.url_imagem}
                                                            alt={`Foto ${idx + 1} do plantio`}
                                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                        />
                                                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md text-[11px] font-medium bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                                                            Ampliar
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-2 text-xs text-gray-500 bg-gray-50 border border-gray-100 rounded-lg px-4 py-3">
                                                <ImageIcon size={16} className="text-gray-400" />
                                                <span>Nenhuma foto anexada a este registro.</span>
                                            </div>
                                        )}

                                        {/* Observações e motivo de rejeição */}
                                        {item.observacoes && (
                                            <div className="bg-gray-50 border border-gray-100 rounded-lg p-3.5 text-sm text-gray-800">
                                                <span className="text-xs font-semibold text-gray-700 block mb-1">
                                                    Observações do colaborador
                                                </span>
                                                <p className="whitespace-pre-wrap">{item.observacoes}</p>
                                            </div>
                                        )}

                                        {item.status === 'rejeitado' && item.motivo_rejeicao && (
                                            <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-xs text-red-700">
                                                <strong>Motivo da rejeição anterior:</strong>{' '}
                                                {item.motivo_rejeicao}
                                            </div>
                                        )}
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* Conteúdo da Aba 2: Regiões e Plantios */}
            {activeTab === 'regioes' && (
                <div className="space-y-6">
                    {/* Resumo por divisão geográfica */}
                    <section className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <h2 className="text-base font-bold text-gray-900">
                                    Resumo por Divisão Geográfica
                                </h2>
                                <p className="text-xs text-gray-500">
                                    Clique em um estado, município ou bairro para filtrar imediatamente os registros abaixo.
                                </p>
                            </div>
                        </div>

                        {loading ? (
                            <div className="h-28 bg-gray-100 rounded-xl animate-pulse" />
                        ) : regionalSummary.length === 0 ? (
                            <p className="text-sm text-gray-500 py-4 text-center">
                                Nenhuma região encontrada para os filtros selecionados.
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {regionalSummary.map((est) => (
                                    <div
                                        key={est.estadoId}
                                        className="bg-gray-50 border border-gray-100 rounded-xl p-4 space-y-3"
                                    >
                                        <button
                                            type="button"
                                            onClick={() => handleSelectRegionFilter(est.estadoId)}
                                            className="w-full flex items-center justify-between gap-2 text-left hover:text-forest-700 transition-colors cursor-pointer"
                                        >
                                            <span className="font-bold text-sm text-gray-900">
                                                {est.estadoNome} ({est.estadoUf})
                                            </span>
                                            <div className="flex items-center gap-1.5 text-xs">
                                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                                                    {est.aprovados} aprov.
                                                </span>
                                                {est.pendentes > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                                                        {est.pendentes} pend.
                                                    </span>
                                                )}
                                            </div>
                                        </button>

                                        <div className="space-y-2.5 pl-2 border-l-2 border-gray-200">
                                            {est.municipios.map((mun) => {
                                                const isMunSelected =
                                                    selectedMunicipioId === String(mun.municipioId);
                                                return (
                                                    <div key={mun.municipioId} className="space-y-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleSelectRegionFilter(
                                                                    est.estadoId,
                                                                    mun.municipioId
                                                                )
                                                            }
                                                            className={`w-full flex items-center justify-between gap-2 text-left px-2 py-1 rounded-lg transition-colors text-xs cursor-pointer ${
                                                                isMunSelected && !selectedBairro
                                                                    ? 'bg-forest-100 text-forest-700'
                                                                    : 'hover:bg-white text-gray-900'
                                                            }`}
                                                        >
                                                            <span className="font-semibold">
                                                                {mun.municipioNome}
                                                            </span>
                                                            <span className="font-mono">
                                                                {mun.aprovados} aprov. / {mun.pendentes}{' '}
                                                                pend.
                                                            </span>
                                                        </button>

                                                        <div className="flex flex-wrap gap-1.5 pl-2">
                                                            {mun.bairros.map((b) => {
                                                                const isBairroSelected =
                                                                    isMunSelected &&
                                                                    selectedBairro ===
                                                                        b.bairro.toLowerCase();
                                                                return (
                                                                    <button
                                                                        key={b.bairro}
                                                                        type="button"
                                                                        onClick={() =>
                                                                            handleSelectRegionFilter(
                                                                                est.estadoId,
                                                                                mun.municipioId,
                                                                                b.bairro
                                                                            )
                                                                        }
                                                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                                                                            isBairroSelected
                                                                                ? 'bg-forest-600 text-white border-forest-600'
                                                                                : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300 hover:text-gray-900'
                                                                        }`}
                                                                    >
                                                                        <span className="font-medium">
                                                                            {b.bairro}
                                                                        </span>
                                                                        <span className="text-[11px] opacity-85">
                                                                            ({b.aprovados}/
                                                                            {b.pendentes})
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Tabela completa dos plantios filtrados */}
                    <section className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                        <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h2 className="text-base font-bold text-gray-900">
                                    Plantios Filtrados ({filteredPlantios.length})
                                </h2>
                                <p className="text-xs text-gray-500">
                                    Lista completa com exportação em CSV e exclusão administrativa.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={handleExportCSV}
                                disabled={filteredPlantios.length === 0}
                                className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                                <Download size={15} />
                                Exportar CSV
                            </button>
                        </div>

                        {loading ? (
                            <div className="p-8 text-center">
                                <Loader2 className="animate-spin text-forest-600 mx-auto" size={28} />
                            </div>
                        ) : filteredPlantios.length === 0 ? (
                            <div className="p-10 text-center text-sm text-gray-500">
                                Nenhum plantio encontrado com os filtros aplicados.
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                            <th className="py-3 px-4">Foto</th>
                                            <th className="py-3 px-4">Espécie</th>
                                            <th className="py-3 px-4">Bioma</th>
                                            <th className="py-3 px-4">Localização</th>
                                            <th className="py-3 px-4">Data</th>
                                            <th className="py-3 px-4">Autor</th>
                                            <th className="py-3 px-4">Status</th>
                                            <th className="py-3 px-4 text-right">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-sm">
                                        {filteredPlantios.map((item) => {
                                            const badge = getPlantioStatusBadge(item.status);
                                            const firstImg = item.plantios_vizinhanca_imagens[0];
                                            const tableImgSrc =
                                                firstImg?.url_micro ||
                                                firstImg?.url_thumbnail ||
                                                firstImg?.url_imagem ||
                                                null;

                                            return (
                                                <tr
                                                    key={item.id}
                                                    className="hover:bg-gray-50 transition-colors"
                                                >
                                                    <td className="py-3 px-4">
                                                        {tableImgSrc ? (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openLightbox(
                                                                        item.plantios_vizinhanca_imagens,
                                                                        0,
                                                                        item.especie?.nome_cientifico ||
                                                                            'Plantio'
                                                                    )
                                                                }
                                                                className="w-11 h-11 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 block hover:opacity-85 transition-opacity cursor-pointer"
                                                                title="Ampliar foto"
                                                            >
                                                                <img
                                                                    src={tableImgSrc}
                                                                    alt={
                                                                        item.especie?.nome_cientifico ||
                                                                        'Foto do plantio'
                                                                    }
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            </button>
                                                        ) : (
                                                            <div className="w-11 h-11 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-center text-gray-400">
                                                                <TreePine size={16} />
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        <p className="font-semibold italic text-gray-900">
                                                            {item.especie?.nome_cientifico ||
                                                                'Não identificada'}
                                                        </p>
                                                        {item.especie?.nome_popular && (
                                                            <p className="text-xs text-gray-500">
                                                                {item.especie.nome_popular}
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="py-3 px-4 text-xs text-gray-600">
                                                        {item.biomas_vizinhanca?.nome || '-'}
                                                    </td>
                                                    <td className="py-3 px-4 text-xs text-gray-600">
                                                        <span className="font-medium text-gray-900 block">
                                                            {item.bairro}
                                                        </span>
                                                        <span>
                                                            {item.municipios?.nome || '-'}
                                                            {item.estados?.uf ? ` - ${item.estados.uf}` : ''}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-4 text-xs text-gray-600 whitespace-nowrap">
                                                        {formatDateBR(item.data_plantio)}
                                                    </td>
                                                    <td className="py-3 px-4 text-xs text-gray-600">
                                                        {item.created_by_name || 'Não informado'}
                                                    </td>
                                                    <td className="py-3 px-4">
                                                        <span
                                                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.className}`}
                                                        >
                                                            {badge.label}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-4 text-right">
                                                        <div className="inline-flex items-center justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setDetailPlantio(item)}
                                                                className="p-1.5 text-gray-400 hover:text-forest-600 hover:bg-forest-50 rounded-lg transition-colors cursor-pointer"
                                                                title="Ver detalhes"
                                                            >
                                                                <Eye size={16} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setDeleteTarget(item)}
                                                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                                title="Excluir plantio"
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
            )}

            {/* Conteúdo da Aba 3: Mapa de Reflorestamento */}
            {activeTab === 'mapa' && (
                <ReforestationMap
                    plantios={filteredPlantios}
                    loading={loading}
                    showStatusBadge
                    showCreatorName
                    onSelectPlantio={setDetailPlantio}
                />
            )}

            {/* Modal de Rejeição */}
            {rejectTarget &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
                        <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                            <div className="flex items-center justify-between p-6 border-b border-gray-100">
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900">
                                        Rejeitar Registro de Plantio
                                    </h3>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Espécie:{' '}
                                        <strong className="italic text-gray-900">
                                            {rejectTarget.especie?.nome_cientifico || 'Não identificada'}
                                        </strong>{' '}
                                        ({rejectTarget.bairro})
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setRejectTarget(null)}
                                    disabled={submittingReject}
                                    className="text-gray-400 hover:text-gray-600 cursor-pointer disabled:opacity-50"
                                    aria-label="Fechar"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="p-6 space-y-2">
                                <label
                                    htmlFor="motivo-rejeicao-plantio"
                                    className="block text-sm font-medium text-gray-700"
                                >
                                    Motivo da rejeição *
                                </label>
                                <textarea
                                    id="motivo-rejeicao-plantio"
                                    rows={4}
                                    value={motivoRejeicao}
                                    onChange={(e) => setMotivoRejeicao(e.target.value)}
                                    placeholder="Informe o que precisa ser corrigido (ex.: foto desfocada, coordenada incorreta, espécie divergente)..."
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none resize-none"
                                />
                            </div>

                            <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => setRejectTarget(null)}
                                    disabled={submittingReject}
                                    className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void handleConfirmRejectPlantio()}
                                    disabled={submittingReject}
                                    className="inline-flex items-center justify-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                    {submittingReject ? (
                                        <>
                                            <Loader2 size={16} className="animate-spin" />
                                            Rejeitando...
                                        </>
                                    ) : (
                                        <>
                                            <XCircle size={16} />
                                            Confirmar Rejeição
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            {/* Modal de Detalhes do Plantio */}
            {detailPlantio &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
                        <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="p-6 border-b border-gray-100 flex items-center justify-between gap-4">
                                <div>
                                    <h3 className="text-xl font-bold italic text-gray-900">
                                        {detailPlantio.especie?.nome_cientifico ||
                                            'Espécie não identificada'}
                                    </h3>
                                    {detailPlantio.especie?.nome_popular && (
                                        <p className="text-xs text-gray-500">
                                            {detailPlantio.especie.nome_popular}
                                        </p>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setDetailPlantio(null)}
                                    className="text-gray-400 hover:text-gray-600 cursor-pointer"
                                    aria-label="Fechar"
                                >
                                    <X size={22} />
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto space-y-5">
                                {detailPlantio.plantios_vizinhanca_imagens.length > 0 && (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {detailPlantio.plantios_vizinhanca_imagens.map((img, idx) => (
                                            <button
                                                key={img.id}
                                                type="button"
                                                onClick={() =>
                                                    openLightbox(
                                                        detailPlantio.plantios_vizinhanca_imagens,
                                                        idx,
                                                        detailPlantio.especie?.nome_cientifico ||
                                                            'Registro de plantio'
                                                    )
                                                }
                                                className="h-36 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 hover:opacity-90 transition-opacity cursor-pointer"
                                            >
                                                <img
                                                    src={img.url_thumbnail || img.url_imagem}
                                                    alt={`Foto ${idx + 1}`}
                                                    className="w-full h-full object-cover"
                                                />
                                            </button>
                                        ))}
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                    <div className="bg-gray-50 border border-gray-100 rounded-lg p-3.5 space-y-1">
                                        <span className="text-xs font-semibold text-gray-600 block">
                                            Localização
                                        </span>
                                        <p className="font-medium text-gray-900">
                                            {detailPlantio.bairro}
                                            {detailPlantio.municipios?.nome
                                                ? `, ${detailPlantio.municipios.nome}`
                                                : ''}
                                            {detailPlantio.estados?.uf
                                                ? ` - ${detailPlantio.estados.uf}`
                                                : ''}
                                        </p>
                                        <p className="text-xs font-mono text-gray-500">
                                            {detailPlantio.latitude.toFixed(5)},{' '}
                                            {detailPlantio.longitude.toFixed(5)}
                                        </p>
                                    </div>

                                    <div className="bg-gray-50 border border-gray-100 rounded-lg p-3.5 space-y-1">
                                        <span className="text-xs font-semibold text-gray-600 block">
                                            Metadados
                                        </span>
                                        <p className="text-xs text-gray-800">
                                            <strong>Bioma:</strong>{' '}
                                            {detailPlantio.biomas_vizinhanca?.nome || 'Não informado'}
                                        </p>
                                        <p className="text-xs text-gray-800">
                                            <strong>Data do plantio:</strong>{' '}
                                            {formatDateBR(detailPlantio.data_plantio)}
                                        </p>
                                        <p className="text-xs text-gray-800">
                                            <strong>Autor:</strong>{' '}
                                            {detailPlantio.created_by_name || 'Não informado'}
                                        </p>
                                    </div>
                                </div>

                                {detailPlantio.observacoes && (
                                    <div className="bg-gray-50 border border-gray-100 rounded-lg p-4 text-sm text-gray-800">
                                        <span className="text-xs font-semibold text-gray-700 block mb-1">
                                            Observações
                                        </span>
                                        <p className="whitespace-pre-wrap">{detailPlantio.observacoes}</p>
                                    </div>
                                )}

                                {detailPlantio.motivo_rejeicao && (
                                    <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-xs text-red-700">
                                        <strong>Motivo da rejeição:</strong>{' '}
                                        {detailPlantio.motivo_rejeicao}
                                    </div>
                                )}
                            </div>

                            <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex flex-wrap items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => setDeleteTarget(detailPlantio)}
                                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 transition-colors text-xs font-medium whitespace-nowrap cursor-pointer"
                                >
                                    <Trash2 size={15} />
                                    Excluir
                                </button>

                                <div className="flex flex-wrap items-center gap-2">
                                    {detailPlantio.status !== 'rejeitado' && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setRejectTarget(detailPlantio);
                                                setMotivoRejeicao('');
                                            }}
                                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 transition-colors text-xs font-medium whitespace-nowrap cursor-pointer"
                                        >
                                            <XCircle size={15} />
                                            Rejeitar
                                        </button>
                                    )}

                                    {detailPlantio.status !== 'aprovado' && (
                                        <button
                                            type="button"
                                            onClick={() => void handleApprovePlantio(detailPlantio)}
                                            disabled={moderatingId === detailPlantio.id}
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-forest-600 text-white hover:bg-forest-700 transition-colors shadow-sm text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
                                        >
                                            {moderatingId === detailPlantio.id ? (
                                                <Loader2 size={15} className="animate-spin" />
                                            ) : (
                                                <CheckCircle2 size={15} />
                                            )}
                                            Aprovar
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            {/* Lightbox de imagens */}
            {lightbox &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
                        <button
                            type="button"
                            onClick={() => setLightbox(null)}
                            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/90 text-gray-900 hover:bg-white shadow-lg transition-colors cursor-pointer"
                            aria-label="Fechar imagem"
                        >
                            <X size={22} />
                        </button>

                        {lightbox.images.length > 1 && (
                            <button
                                type="button"
                                onClick={() =>
                                    setLightbox((prev) =>
                                        prev
                                            ? {
                                                  ...prev,
                                                  index:
                                                      (prev.index - 1 + prev.images.length) %
                                                      prev.images.length,
                                              }
                                            : null
                                    )
                                }
                                className="absolute left-4 p-2.5 rounded-full bg-white/90 text-gray-900 hover:bg-white shadow-lg transition-colors cursor-pointer"
                                aria-label="Foto anterior"
                            >
                                <ChevronLeft size={24} />
                            </button>
                        )}

                        <div className="bg-white rounded-xl shadow-xl p-4 max-w-4xl max-h-[85vh] flex flex-col items-center gap-3">
                            <img
                                src={lightbox.images[lightbox.index]?.url_imagem}
                                alt={`${lightbox.title} - foto ${lightbox.index + 1}`}
                                className="max-h-[72vh] max-w-full rounded-lg object-contain"
                            />
                            <p className="text-xs text-gray-600 font-medium">
                                {lightbox.title} ({lightbox.index + 1} de {lightbox.images.length})
                            </p>
                        </div>

                        {lightbox.images.length > 1 && (
                            <button
                                type="button"
                                onClick={() =>
                                    setLightbox((prev) =>
                                        prev
                                            ? {
                                                  ...prev,
                                                  index: (prev.index + 1) % prev.images.length,
                                              }
                                            : null
                                    )
                                }
                                className="absolute right-4 p-2.5 rounded-full bg-white/90 text-gray-900 hover:bg-white shadow-lg transition-colors cursor-pointer"
                                aria-label="Próxima foto"
                            >
                                <ChevronRight size={24} />
                            </button>
                        )}
                    </div>,
                    document.body
                )}

            {/* Modal de Confirmação de Exclusão */}
            <ConfirmDeleteModal
                isOpen={Boolean(deleteTarget)}
                onClose={() => !deleting && setDeleteTarget(null)}
                onConfirm={() => void handleConfirmDeletePlantio()}
                loading={deleting}
                title="Excluir Plantio?"
                itemName={
                    deleteTarget
                        ? `${deleteTarget.especie?.nome_cientifico || 'Plantio'} (${deleteTarget.bairro})`
                        : ''
                }
                description="O registro e suas fotos serão removidos permanentemente."
            />
        </div>
    );
}
