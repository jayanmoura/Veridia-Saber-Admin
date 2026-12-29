import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
    AlertCircle,
    Calendar,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Loader2,
    MapPin,
    RotateCcw,
    Sprout,
    TreePine,
    X,
} from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { sanitizeOrgaoConteudo } from './morfologiaSanitize';
import { ReforestationMap } from '../../components/Maps/ReforestationMap';
import {
    vizinhancaRepo,
    type BiomaDetail,
    type BiomaWithSpeciesCount,
    type PlantioImagemRow,
    type PlantioVizinhancaDetail,
} from '../../services/vizinhancaRepo';

type BiomaTab = 'como_plantar' | 'cuidados' | 'especies' | 'base_legal' | 'bibliografia';

interface LightboxState {
    images: PlantioImagemRow[];
    index: number;
    title: string;
}

const PROSE_CLASSES = `
  text-neutral-700 text-base leading-relaxed font-normal
  [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-forest-900 [&_h1]:mb-3 [&_h1]:mt-5
  [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-forest-900 [&_h2]:mb-2.5 [&_h2]:mt-5
  [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-forest-800 [&_h3]:mb-2 [&_h3]:mt-4
  [&_p]:mb-3 [&_p]:leading-relaxed [&_p]:text-neutral-700
  [&_strong]:font-semibold [&_strong]:text-forest-900
  [&_em]:italic [&_em]:text-neutral-700
  [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ul]:space-y-1.5
  [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_ol]:space-y-1.5
  [&_li]:leading-relaxed [&_li]:text-neutral-700
  [&_blockquote]:border-l-4 [&_blockquote]:border-forest-400
  [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-neutral-700 [&_blockquote]:my-4
  [&_a]:text-forest-800 [&_a]:underline [&_a:hover]:text-forest-900
  [&_img]:rounded-xl [&_img]:my-4 [&_img]:max-w-full [&_img]:border [&_img]:border-forest-200
  [&_hr]:border-forest-200 [&_hr]:my-5
`;

const SELECT_CLASSES =
    'text-sm border border-forest-200 rounded-lg appearance-none pl-3.5 pr-9 py-2 bg-white text-forest-900 focus:outline-none focus:border-forest-400 cursor-pointer font-medium';

function formatDateBR(dateStr: string | null | undefined): string {
    if (!dateStr) return 'Data não informada';
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00` : dateStr;
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('pt-BR');
}

function formatPorteLabel(porte: string | null | undefined): string | null {
    if (!porte) return null;
    switch (porte.toLowerCase()) {
        case 'pequeno':
            return 'Porte pequeno';
        case 'medio':
        case 'médio':
            return 'Porte médio';
        case 'grande':
            return 'Porte grande';
        default:
            return `Porte: ${porte}`;
    }
}

function hasTextContent(value: string | null | undefined): boolean {
    return Boolean(value && value.replace(/<[^>]*>/g, '').trim().length > 0);
}

export default function VizinhancaVerdePage() {
    const { slug } = useParams<{ slug?: string }>();
    const navigate = useNavigate();

    const isLocalhost =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const adminOrigin = isLocalhost ? '' : 'https://painel-admin.veridiasaber.com.br';
    const participarUrl = `${adminOrigin}/participar-vizinhanca-verde`;

    // Biomas
    const [biomas, setBiomas] = useState<BiomaWithSpeciesCount[]>([]);
    const [loadingBiomas, setLoadingBiomas] = useState(true);
    const [biomasError, setBiomasError] = useState<string | null>(null);
    const [selectedBiomaId, setSelectedBiomaId] = useState<number | null>(null);
    const [selectedBioma, setSelectedBioma] = useState<BiomaDetail | null>(null);
    const [loadingBiomaDetail, setLoadingBiomaDetail] = useState(false);
    const [biomaDetailError, setBiomaDetailError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<BiomaTab>('como_plantar');

    // Plantios aprovados (Mapa de Reflorestamento público)
    const [approvedPlantios, setApprovedPlantios] = useState<PlantioVizinhancaDetail[]>([]);
    const [loadingPlantios, setLoadingPlantios] = useState(true);
    const [plantiosError, setPlantiosError] = useState<string | null>(null);

    // Filtros do mapa público
    const [selectedEstadoId, setSelectedEstadoId] = useState('');
    const [selectedMunicipioId, setSelectedMunicipioId] = useState('');
    const [selectedBairro, setSelectedBairro] = useState('');
    const [selectedEspecieId, setSelectedEspecieId] = useState('');

    // Modal e lightbox
    const [selectedPlantio, setSelectedPlantio] = useState<PlantioVizinhancaDetail | null>(null);
    const [lightbox, setLightbox] = useState<LightboxState | null>(null);

    useEffect(() => {
        document.title = selectedBioma
            ? `${selectedBioma.nome} | Vizinhança Verde | Veridia Saber`
            : 'Vizinhança Verde | Veridia Saber';
    }, [selectedBioma]);

    const loadInitialData = useCallback(async () => {
        setLoadingBiomas(true);
        setLoadingPlantios(true);
        setBiomasError(null);
        setPlantiosError(null);

        const [biomasRes, plantiosRes] = await Promise.allSettled([
            vizinhancaRepo.listBiomas(true),
            vizinhancaRepo.listPlantios({ status: 'aprovado' }),
        ]);

        if (biomasRes.status === 'fulfilled') {
            setBiomas(biomasRes.value);
        } else {
            console.error('Erro ao carregar biomas publicados:', biomasRes.reason);
            setBiomasError('Não foi possível carregar os guias de biomas no momento.');
        }
        setLoadingBiomas(false);

        if (plantiosRes.status === 'fulfilled') {
            setApprovedPlantios(plantiosRes.value);
        } else {
            console.error('Erro ao carregar plantios aprovados:', plantiosRes.reason);
            setPlantiosError('Não foi possível carregar os registros do mapa no momento.');
        }
        setLoadingPlantios(false);
    }, []);

    useEffect(() => {
        void loadInitialData();
    }, [loadInitialData]);

    // Sincroniza seleção inicial ou por slug
    useEffect(() => {
        if (loadingBiomas || biomas.length === 0) return;

        if (slug) {
            const matched = biomas.find((b) => b.slug === slug);
            if (matched) {
                setSelectedBiomaId((prev) => (prev === matched.id ? prev : matched.id));
                return;
            }
        }

        setSelectedBiomaId((prev) => {
            if (prev !== null && biomas.some((b) => b.id === prev)) {
                return prev;
            }
            return biomas[0].id;
        });
    }, [biomas, slug, loadingBiomas]);

    // Carrega detalhes completos do bioma selecionado
    useEffect(() => {
        if (selectedBiomaId === null) {
            setSelectedBioma(null);
            return;
        }
        let cancelled = false;
        const fetchDetail = async () => {
            setLoadingBiomaDetail(true);
            setBiomaDetailError(null);
            try {
                const detail = await vizinhancaRepo.getBiomaById(selectedBiomaId);
                if (!cancelled) {
                    setSelectedBioma(detail);
                }
            } catch (err) {
                console.error('Erro ao carregar detalhes do bioma:', err);
                if (!cancelled) {
                    setBiomaDetailError('Não foi possível carregar os detalhes deste bioma.');
                }
            } finally {
                if (!cancelled) {
                    setLoadingBiomaDetail(false);
                }
            }
        };
        void fetchDetail();
        return () => {
            cancelled = true;
        };
    }, [selectedBiomaId]);

    const handleSelectBiomaById = (biomaIdValue: string) => {
        const numericId = Number(biomaIdValue);
        const bioma = biomas.find((b) => b.id === numericId);
        if (!bioma) return;
        setSelectedBiomaId(bioma.id);
        navigate(`/vizinhanca-verde/${bioma.slug}`, { replace: true });
    };

    const scrollToMap = () => {
        const el = document.getElementById('mapa-reflorestamento');
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    // Métricas ao vivo para o card editorial
    const liveMetrics = useMemo(() => {
        const municipiosSet = new Set<number>();
        for (const p of approvedPlantios) {
            municipiosSet.add(p.municipio_id);
        }
        return {
            totalArvores: approvedPlantios.length,
            totalMunicipios: municipiosSet.size,
        };
    }, [approvedPlantios]);

    // Opções derivadas dos plantios aprovados para os filtros do mapa público
    const estadoOptions = useMemo(() => {
        const map = new Map<number, { id: number; label: string; count: number }>();
        for (const p of approvedPlantios) {
            if (!p.estados) continue;
            const existing = map.get(p.estado_id);
            if (existing) {
                existing.count += 1;
            } else {
                map.set(p.estado_id, {
                    id: p.estado_id,
                    label: `${p.estados.nome} (${p.estados.uf})`,
                    count: 1,
                });
            }
        }
        return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
    }, [approvedPlantios]);

    const municipioOptions = useMemo(() => {
        const map = new Map<number, { id: number; label: string; count: number }>();
        for (const p of approvedPlantios) {
            if (selectedEstadoId && p.estado_id !== Number(selectedEstadoId)) continue;
            if (!p.municipios) continue;
            const existing = map.get(p.municipio_id);
            if (existing) {
                existing.count += 1;
            } else {
                map.set(p.municipio_id, {
                    id: p.municipio_id,
                    label: p.municipios.nome,
                    count: 1,
                });
            }
        }
        return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
    }, [approvedPlantios, selectedEstadoId]);

    const bairroOptions = useMemo(() => {
        const map = new Map<string, { key: string; label: string; count: number }>();
        for (const p of approvedPlantios) {
            if (selectedEstadoId && p.estado_id !== Number(selectedEstadoId)) continue;
            if (selectedMunicipioId && p.municipio_id !== Number(selectedMunicipioId)) continue;
            const trimmed = p.bairro.trim();
            if (!trimmed) continue;
            const key = trimmed.toLowerCase();
            const existing = map.get(key);
            if (existing) {
                existing.count += 1;
            } else {
                map.set(key, { key, label: trimmed, count: 1 });
            }
        }
        return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
    }, [approvedPlantios, selectedEstadoId, selectedMunicipioId]);

    const especieOptions = useMemo(() => {
        const map = new Map<string, { id: string; label: string; count: number }>();
        for (const p of approvedPlantios) {
            if (!p.especie) continue;
            const existing = map.get(p.especie.id);
            const label = p.especie.nome_popular
                ? `${p.especie.nome_cientifico} (${p.especie.nome_popular})`
                : p.especie.nome_cientifico;
            if (existing) {
                existing.count += 1;
            } else {
                map.set(p.especie.id, { id: p.especie.id, label, count: 1 });
            }
        }
        return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
    }, [approvedPlantios]);

    const filteredPlantios = useMemo(() => {
        return approvedPlantios.filter((p) => {
            if (selectedEstadoId && p.estado_id !== Number(selectedEstadoId)) return false;
            if (selectedMunicipioId && p.municipio_id !== Number(selectedMunicipioId)) return false;
            if (selectedBairro && p.bairro.trim().toLowerCase() !== selectedBairro) return false;
            if (selectedEspecieId && p.especie_id !== selectedEspecieId) return false;
            return true;
        });
    }, [
        approvedPlantios,
        selectedEstadoId,
        selectedMunicipioId,
        selectedBairro,
        selectedEspecieId,
    ]);

    const hasMapFilters = Boolean(
        selectedEstadoId || selectedMunicipioId || selectedBairro || selectedEspecieId
    );

    const handleClearMapFilters = () => {
        setSelectedEstadoId('');
        setSelectedMunicipioId('');
        setSelectedBairro('');
        setSelectedEspecieId('');
    };

    const slugNotFound =
        Boolean(slug) && !loadingBiomas && biomas.length > 0 && !biomas.some((b) => b.slug === slug);

    const openLightbox = (images: PlantioImagemRow[], index: number, title: string) => {
        if (images.length === 0) return;
        setLightbox({ images, index, title });
    };

    const biomaTabs: Array<{ id: BiomaTab; label: string }> = [
        { id: 'como_plantar', label: 'Como plantar' },
        { id: 'cuidados', label: 'Cuidados essenciais' },
        {
            id: 'especies',
            label: `Espécies nativas (${selectedBioma ? selectedBioma.bioma_especies.length : 0})`,
        },
        { id: 'base_legal', label: 'Base legal' },
        { id: 'bibliografia', label: 'Bibliografia' },
    ];

    return (
        <div className="min-h-screen flex flex-col bg-forest-50 text-neutral-950">
            <Navbar />

            <main className="flex-grow">
                {/* 1. Abertura editorial (espelhando AboutVeridia.tsx) */}
                <section className="pt-12 pb-10 px-6">
                    <div className="container mx-auto max-w-6xl space-y-8">
                        <div className="text-left pb-4 border-b border-forest-200">
                            <span className="text-forest-600 text-xs font-bold uppercase tracking-widest block mb-2">
                                VIZINHANÇA VERDE · ARBORIZAÇÃO CONSCIENTE
                            </span>
                            <h1 className="text-2xl md:text-3xl font-bold text-forest-900">
                                Plantar árvores nativas para refrescar nossas cidades
                            </h1>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start text-left">
                            {/* Coluna Esquerda: Texto e ações */}
                            <div className="space-y-5">
                                <p className="text-neutral-700 text-base leading-relaxed font-normal">
                                    O projeto <span className="font-semibold text-forest-900">Vizinhança Verde</span> orienta o plantio de espécies nativas adequadas a calçadas, praças e quintais para amenizar ondas de calor e devolver sombra e biodiversidade aos bairros.
                                </p>
                                <p className="text-neutral-700 text-base leading-relaxed font-normal">
                                    Consulte as recomendações técnicas de cada bioma e acompanhe no mapa as mudas plantadas pela comunidade com registro georreferenciado.
                                </p>

                                <div className="pt-2 flex flex-wrap items-center gap-5">
                                    <a
                                        href={participarUrl}
                                        className="px-6 py-2 border-2 border-forest-900 text-forest-900 hover:bg-forest-900/5 font-bold rounded-full transition-all duration-300 cursor-pointer text-sm inline-flex items-center gap-2"
                                    >
                                        Quero ser Colaborador de Plantio →
                                    </a>

                                    <button
                                        type="button"
                                        onClick={scrollToMap}
                                        className="text-sm font-semibold text-forest-600 hover:text-forest-900 transition-colors cursor-pointer inline-flex items-center gap-1"
                                    >
                                        Ver Mapa de Reflorestamento ↓
                                    </button>
                                </div>
                            </div>

                            {/* Coluna Direita: Card de métricas limpo */}
                            <div className="bg-white rounded-2xl border border-forest-200 p-6 shadow-xs">
                                <div className="space-y-1">
                                    <div className="flex justify-between items-center py-3 border-b border-forest-200">
                                        <span className="text-sm text-forest-600/70 font-semibold">
                                            Árvores plantadas
                                        </span>
                                        <span className="text-sm font-semibold text-forest-900">
                                            {loadingPlantios ? '...' : liveMetrics.totalArvores}
                                        </span>
                                    </div>

                                    <div className="flex justify-between items-center py-3 border-b border-forest-200">
                                        <span className="text-sm text-forest-600/70 font-semibold">
                                            Municípios participantes
                                        </span>
                                        <span className="text-sm font-semibold text-forest-900">
                                            {loadingPlantios ? '...' : liveMetrics.totalMunicipios}
                                        </span>
                                    </div>

                                    <div className="flex justify-between items-center py-3">
                                        <span className="text-sm text-forest-600/70 font-semibold">
                                            Biomas disponíveis
                                        </span>
                                        <span className="text-sm font-semibold text-forest-900">
                                            {loadingBiomas ? '...' : biomas.length}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 2. Guia por Bioma */}
                <section id="guia-bioma" className="scroll-mt-24 py-10 px-6">
                    <div className="container mx-auto max-w-6xl space-y-6">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-forest-200">
                            <div className="text-left">
                                <span className="text-forest-600 text-xs font-bold uppercase tracking-widest block mb-2">
                                    GUIA DE PLANTIO
                                </span>
                                <h2 className="text-2xl md:text-3xl font-bold text-forest-900">
                                    Escolha o seu bioma
                                </h2>
                            </div>

                            {!loadingBiomas && biomas.length > 0 && (
                                <div className="flex items-center gap-2">
                                    <label
                                        htmlFor="select-bioma"
                                        className="text-sm font-medium text-forest-600"
                                    >
                                        Bioma:
                                    </label>
                                    <div className="relative">
                                        <select
                                            id="select-bioma"
                                            value={selectedBiomaId ?? ''}
                                            onChange={(e) => handleSelectBiomaById(e.target.value)}
                                            className={SELECT_CLASSES}
                                        >
                                            {biomas.map((bioma) => (
                                                <option key={bioma.id} value={bioma.id}>
                                                    {bioma.nome} ({bioma.species_count}{' '}
                                                    {bioma.species_count === 1 ? 'espécie' : 'espécies'})
                                                </option>
                                            ))}
                                        </select>
                                        <ChevronDown
                                            size={16}
                                            aria-hidden="true"
                                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-forest-600"
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {slugNotFound && (
                            <div className="bg-white rounded-2xl border border-forest-200 px-5 py-3.5 text-sm text-neutral-700 flex items-center gap-2.5 shadow-xs">
                                <AlertCircle size={16} className="text-forest-600 shrink-0" />
                                <span>
                                    O bioma informado na URL não foi encontrado. Exibindo o guia disponível.
                                </span>
                            </div>
                        )}

                        {loadingBiomas ? (
                            <div className="bg-white rounded-2xl border border-forest-200 p-10 shadow-xs flex items-center justify-center gap-3">
                                <Loader2 size={22} className="animate-spin text-forest-600" />
                                <span className="text-sm font-medium text-forest-600">
                                    Carregando guias por bioma...
                                </span>
                            </div>
                        ) : biomasError ? (
                            <div className="bg-white rounded-2xl border border-forest-200 p-8 text-sm text-neutral-700 flex items-center gap-3 shadow-xs">
                                <AlertCircle size={18} className="text-earth-600 shrink-0" />
                                <span>{biomasError}</span>
                            </div>
                        ) : biomas.length === 0 ? (
                            <div className="bg-white rounded-2xl border border-forest-200 p-8 text-center shadow-xs space-y-2">
                                <p className="text-base font-bold text-forest-900">
                                    Guias por bioma em preparação
                                </p>
                                <p className="text-sm text-neutral-700 max-w-xl mx-auto leading-relaxed">
                                    Nossa equipe está finalizando a curadoria científica dos guias regionais. Enquanto isso, explore o Mapa de Reflorestamento abaixo ou participe como colaborador.
                                </p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-2xl border border-forest-200 shadow-xs overflow-hidden">
                                {loadingBiomaDetail ? (
                                    <div className="p-12 flex items-center justify-center gap-3">
                                        <Loader2 size={22} className="animate-spin text-forest-600" />
                                        <span className="text-sm font-medium text-forest-600">
                                            Carregando guia do bioma...
                                        </span>
                                    </div>
                                ) : biomaDetailError ? (
                                    <div className="p-8 text-sm text-neutral-700 flex items-center gap-2.5">
                                        <AlertCircle size={18} className="text-earth-600 shrink-0" />
                                        <span>{biomaDetailError}</span>
                                    </div>
                                ) : selectedBioma ? (
                                    <>
                                        {/* Faixa superior discreta */}
                                        {selectedBioma.imagem_capa && (
                                            <img
                                                src={selectedBioma.imagem_capa}
                                                alt={selectedBioma.nome}
                                                className="w-full h-48 object-cover border-b border-forest-200"
                                            />
                                        )}

                                        <div className="px-6 pt-6 pb-4 border-b border-forest-200 space-y-1.5 text-left">
                                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                                <h3 className="text-xl md:text-2xl font-bold text-forest-900">
                                                    {selectedBioma.nome}
                                                </h3>
                                                <span className="text-xs font-semibold text-forest-600">
                                                    {selectedBioma.bioma_especies.length}{' '}
                                                    {selectedBioma.bioma_especies.length === 1
                                                        ? 'espécie catalogada'
                                                        : 'espécies catalogadas'}
                                                </span>
                                            </div>
                                            {selectedBioma.resumo && (
                                                <p className="text-neutral-700 text-base leading-relaxed font-normal">
                                                    {selectedBioma.resumo}
                                                </p>
                                            )}
                                        </div>

                                        {/* Barra de 5 sub-abas leves */}
                                        <div
                                            role="tablist"
                                            aria-label="Seções do guia do bioma"
                                            className="border-b border-forest-200 px-6 flex flex-wrap gap-6"
                                        >
                                            {biomaTabs.map((tab) => {
                                                const isActive = activeTab === tab.id;
                                                return (
                                                    <button
                                                        key={tab.id}
                                                        type="button"
                                                        role="tab"
                                                        aria-selected={isActive}
                                                        onClick={() => setActiveTab(tab.id)}
                                                        className={
                                                            isActive
                                                                ? 'border-b-2 border-forest-900 text-forest-900 font-semibold py-3.5 text-sm cursor-pointer'
                                                                : 'border-b-2 border-transparent text-forest-600 hover:text-forest-900 py-3.5 text-sm font-medium cursor-pointer transition-colors'
                                                        }
                                                    >
                                                        {tab.label}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {/* Corpo da aba ativa */}
                                        <div className="p-6 md:p-8 text-left">
                                            {activeTab === 'como_plantar' && (
                                                hasTextContent(selectedBioma.como_plantar) ? (
                                                    <div
                                                        className={PROSE_CLASSES}
                                                        dangerouslySetInnerHTML={{
                                                            __html: sanitizeOrgaoConteudo(
                                                                selectedBioma.como_plantar
                                                            ),
                                                        }}
                                                    />
                                                ) : (
                                                    <p className="text-sm text-neutral-700 italic">
                                                        Orientações de plantio em preparação para este bioma.
                                                    </p>
                                                )
                                            )}

                                            {activeTab === 'cuidados' && (
                                                hasTextContent(selectedBioma.cuidados_plantio) ? (
                                                    <div
                                                        className={PROSE_CLASSES}
                                                        dangerouslySetInnerHTML={{
                                                            __html: sanitizeOrgaoConteudo(
                                                                selectedBioma.cuidados_plantio
                                                            ),
                                                        }}
                                                    />
                                                ) : (
                                                    <p className="text-sm text-neutral-700 italic">
                                                        Orientações de cuidados essenciais em preparação para este bioma.
                                                    </p>
                                                )
                                            )}

                                            {activeTab === 'especies' && (
                                                selectedBioma.bioma_especies.length === 0 ? (
                                                    <p className="text-sm text-neutral-700 italic">
                                                        Nenhuma espécie nativa vinculada a este bioma ainda.
                                                    </p>
                                                ) : (
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                                                        {selectedBioma.bioma_especies.map((item) => {
                                                            const especie = item.especie;
                                                            const photoUrl =
                                                                especie?.imagens?.[0]?.url_thumbnail ||
                                                                especie?.imagens?.[0]?.url_imagem ||
                                                                null;
                                                            const porteLabel = formatPorteLabel(item.porte);

                                                            return (
                                                                <div
                                                                    key={item.id}
                                                                    className="bg-forest-50/40 border border-forest-200 rounded-xl overflow-hidden flex flex-col"
                                                                >
                                                                    <div className="h-40 bg-forest-50 border-b border-forest-200 overflow-hidden">
                                                                        {photoUrl ? (
                                                                            <img
                                                                                src={photoUrl}
                                                                                alt={
                                                                                    especie?.nome_cientifico ||
                                                                                    'Espécie nativa'
                                                                                }
                                                                                className="w-full h-full object-cover"
                                                                            />
                                                                        ) : (
                                                                            <div className="w-full h-full flex items-center justify-center text-forest-400">
                                                                                <TreePine size={32} />
                                                                            </div>
                                                                        )}
                                                                    </div>

                                                                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                                                                        <div className="space-y-2.5">
                                                                            <div>
                                                                                <h4 className="text-base font-bold italic text-forest-900 leading-snug">
                                                                                    {especie?.nome_cientifico ||
                                                                                        'Espécie não informada'}
                                                                                </h4>
                                                                                {especie?.nome_popular && (
                                                                                    <p className="text-sm text-neutral-700">
                                                                                        {especie.nome_popular}
                                                                                    </p>
                                                                                )}
                                                                                {especie?.familia?.familia_nome && (
                                                                                    <p className="text-xs text-forest-600 font-medium mt-0.5">
                                                                                        {especie.familia.familia_nome}
                                                                                    </p>
                                                                                )}
                                                                            </div>

                                                                            <div className="flex flex-wrap gap-1.5">
                                                                                {porteLabel && (
                                                                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white text-forest-900 border border-forest-200">
                                                                                        {porteLabel}
                                                                                    </span>
                                                                                )}
                                                                                {item.tipo_raiz && (
                                                                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white text-neutral-700 border border-forest-200">
                                                                                        Raiz: {item.tipo_raiz}
                                                                                    </span>
                                                                                )}
                                                                                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white text-forest-900 border border-forest-200">
                                                                                    {item.adequada_calcada
                                                                                        ? 'Calçada: Sim'
                                                                                        : 'Calçada: Não'}
                                                                                </span>
                                                                                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white text-forest-900 border border-forest-200">
                                                                                    {item.adequada_sob_fiacao
                                                                                        ? 'Sob fiação: Sim'
                                                                                        : 'Sob fiação: Evitar'}
                                                                                </span>
                                                                                {item.distancia_minima_poste && (
                                                                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white text-neutral-700 border border-forest-200">
                                                                                        Poste: {item.distancia_minima_poste}
                                                                                    </span>
                                                                                )}
                                                                            </div>

                                                                            {item.recomendacao_plantio && (
                                                                                <p className="text-xs text-neutral-700 leading-relaxed">
                                                                                    {item.recomendacao_plantio}
                                                                                </p>
                                                                            )}
                                                                        </div>

                                                                        {especie?.id && (
                                                                            <Link
                                                                                to={`/catalogo/especie/${especie.id}`}
                                                                                className="inline-flex items-center gap-1 text-xs font-semibold text-forest-900 hover:text-forest-600 transition-colors pt-1"
                                                                            >
                                                                                Ver ficha →
                                                                            </Link>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )
                                            )}

                                            {activeTab === 'base_legal' && (
                                                <div className="space-y-6">
                                                    {hasTextContent(selectedBioma.legislacao_orientacoes) ? (
                                                        <div
                                                            className={PROSE_CLASSES}
                                                            dangerouslySetInnerHTML={{
                                                                __html: sanitizeOrgaoConteudo(
                                                                    selectedBioma.legislacao_orientacoes
                                                                ),
                                                            }}
                                                        />
                                                    ) : (
                                                        <p className="text-sm text-neutral-700 italic">
                                                            Compilação jurídica em atualização para este bioma.
                                                        </p>
                                                    )}

                                                    <p className="text-xs text-neutral-700 pt-4 border-t border-forest-200">
                                                        As orientações têm caráter informativo e não substituem a consulta às normas da prefeitura local. Leia também nossa{' '}
                                                        <Link
                                                            to="/isencao"
                                                            className="font-semibold text-forest-900 underline hover:text-forest-600"
                                                        >
                                                            Isenção de responsabilidade
                                                        </Link>
                                                        .
                                                    </p>
                                                </div>
                                            )}

                                            {activeTab === 'bibliografia' && (
                                                hasTextContent(selectedBioma.bibliografia) ? (
                                                    <div
                                                        className={PROSE_CLASSES}
                                                        dangerouslySetInnerHTML={{
                                                            __html: sanitizeOrgaoConteudo(
                                                                selectedBioma.bibliografia
                                                            ),
                                                        }}
                                                    />
                                                ) : (
                                                    <p className="text-sm text-neutral-700 italic">
                                                        Referências bibliográficas em atualização para este bioma.
                                                    </p>
                                                )
                                            )}
                                        </div>
                                    </>
                                ) : null}
                            </div>
                        )}
                    </div>
                </section>

                {/* 3. Mapa de Reflorestamento (espelhando FamiliesSection.tsx) */}
                <section id="mapa-reflorestamento" className="scroll-mt-24 pt-10 pb-16 px-6">
                    <div className="container mx-auto max-w-6xl space-y-6">
                        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-forest-200">
                            <div className="text-left">
                                <span className="text-forest-600 text-xs font-bold uppercase tracking-widest block mb-2">
                                    MAPA DE REFLORESTAMENTO
                                </span>
                                <h2 className="text-2xl md:text-3xl font-bold text-forest-900">
                                    Árvores Plantadas pela Comunidade
                                </h2>
                            </div>

                            {hasMapFilters && (
                                <button
                                    type="button"
                                    onClick={handleClearMapFilters}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-600 hover:text-forest-900 px-2.5 py-2 cursor-pointer transition-colors self-start sm:self-auto"
                                >
                                    <RotateCcw size={13} />
                                    Limpar filtros
                                </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="relative w-full">
                                <select
                                    aria-label="Filtrar por estado"
                                    value={selectedEstadoId}
                                    onChange={(e) => {
                                        setSelectedEstadoId(e.target.value);
                                        setSelectedMunicipioId('');
                                        setSelectedBairro('');
                                    }}
                                    className={`${SELECT_CLASSES} w-full`}
                                >
                                    <option value="">Estado: Todos</option>
                                    {estadoOptions.map((est) => (
                                        <option key={est.id} value={String(est.id)}>
                                            {est.label} ({est.count})
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown
                                    size={16}
                                    aria-hidden="true"
                                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-forest-600"
                                />
                            </div>

                            <div className="relative w-full">
                                <select
                                    aria-label="Filtrar por município"
                                    value={selectedMunicipioId}
                                    onChange={(e) => {
                                        setSelectedMunicipioId(e.target.value);
                                        setSelectedBairro('');
                                    }}
                                    disabled={municipioOptions.length === 0}
                                    className={`${SELECT_CLASSES} w-full disabled:opacity-50 disabled:cursor-not-allowed`}
                                >
                                    <option value="">Município: Todos</option>
                                    {municipioOptions.map((mun) => (
                                        <option key={mun.id} value={String(mun.id)}>
                                            {mun.label} ({mun.count})
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown
                                    size={16}
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-forest-600 ${
                                        municipioOptions.length === 0 ? 'opacity-40' : ''
                                    }`}
                                />
                            </div>

                            <div className="relative w-full">
                                <select
                                    aria-label="Filtrar por bairro"
                                    value={selectedBairro}
                                    onChange={(e) => setSelectedBairro(e.target.value)}
                                    disabled={bairroOptions.length === 0}
                                    className={`${SELECT_CLASSES} w-full disabled:opacity-50 disabled:cursor-not-allowed`}
                                >
                                    <option value="">Bairro: Todos</option>
                                    {bairroOptions.map((b) => (
                                        <option key={b.key} value={b.key}>
                                            {b.label} ({b.count})
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown
                                    size={16}
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-forest-600 ${
                                        bairroOptions.length === 0 ? 'opacity-40' : ''
                                    }`}
                                />
                            </div>

                            <div className="relative w-full">
                                <select
                                    aria-label="Filtrar por espécie"
                                    value={selectedEspecieId}
                                    onChange={(e) => setSelectedEspecieId(e.target.value)}
                                    disabled={especieOptions.length === 0}
                                    className={`${SELECT_CLASSES} w-full disabled:opacity-50 disabled:cursor-not-allowed`}
                                >
                                    <option value="">Espécie: Todas</option>
                                    {especieOptions.map((esp) => (
                                        <option key={esp.id} value={esp.id}>
                                            {esp.label} ({esp.count})
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown
                                    size={16}
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-forest-600 ${
                                        especieOptions.length === 0 ? 'opacity-40' : ''
                                    }`}
                                />
                            </div>
                        </div>

                        {plantiosError && (
                            <div className="bg-white rounded-2xl border border-forest-200 px-5 py-3.5 text-sm text-neutral-700 flex items-center gap-2.5 shadow-xs">
                                <AlertCircle size={16} className="text-earth-600 shrink-0" />
                                <span>{plantiosError}</span>
                            </div>
                        )}

                        <ReforestationMap
                            plantios={filteredPlantios}
                            loading={loadingPlantios}
                            heightClass="h-[480px]"
                            onSelectPlantio={setSelectedPlantio}
                        />
                    </div>
                </section>

            </main>

            <Footer />

            {/* Modal de Detalhes do Plantio (público: sem dados pessoais do autor) */}
            {selectedPlantio &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                        <div
                            className="absolute inset-0 bg-black/50"
                            onClick={() => setSelectedPlantio(null)}
                        />
                        <div className="relative bg-white border border-forest-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-fade-in-up">
                            <div className="px-6 py-4 bg-white border-b border-forest-200 flex items-center justify-between gap-4">
                                <div className="min-w-0 text-left">
                                    <h3 className="text-lg font-bold italic text-forest-900 truncate">
                                        {selectedPlantio.especie?.nome_cientifico ||
                                            'Espécie não identificada'}
                                    </h3>
                                    {selectedPlantio.especie?.nome_popular && (
                                        <p className="text-xs text-neutral-700">
                                            {selectedPlantio.especie.nome_popular}
                                        </p>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedPlantio(null)}
                                    className="p-2 rounded-full text-neutral-700 hover:bg-forest-50 transition-colors shrink-0 cursor-pointer"
                                    aria-label="Fechar"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto space-y-5 text-left">
                                {selectedPlantio.plantios_vizinhanca_imagens.length > 0 ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {selectedPlantio.plantios_vizinhanca_imagens.map(
                                            (img, idx) => (
                                                <button
                                                    key={img.id}
                                                    type="button"
                                                    onClick={() =>
                                                        openLightbox(
                                                            selectedPlantio.plantios_vizinhanca_imagens,
                                                            idx,
                                                            selectedPlantio.especie
                                                                ?.nome_cientifico ||
                                                                'Árvore plantada'
                                                        )
                                                    }
                                                    className="h-36 rounded-xl overflow-hidden border border-forest-200 bg-forest-50 hover:opacity-90 transition-opacity cursor-pointer"
                                                >
                                                    <img
                                                        src={img.url_thumbnail || img.url_imagem}
                                                        alt={`Foto ${idx + 1} do plantio`}
                                                        className="w-full h-full object-cover"
                                                    />
                                                </button>
                                            )
                                        )}
                                    </div>
                                ) : (
                                    <div className="h-28 rounded-xl border border-forest-200 bg-forest-50/50 flex flex-col items-center justify-center text-neutral-400">
                                        <TreePine size={26} />
                                        <span className="text-xs mt-1">Sem fotos disponíveis</span>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                    <div className="bg-forest-50/50 border border-forest-200 rounded-xl p-3.5 space-y-1.5">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-600">
                                            <MapPin size={13} />
                                            Localização
                                        </span>
                                        <p className="font-medium text-neutral-950">
                                            {selectedPlantio.bairro}
                                            {selectedPlantio.municipios?.nome
                                                ? `, ${selectedPlantio.municipios.nome}`
                                                : ''}
                                            {selectedPlantio.estados?.uf
                                                ? ` - ${selectedPlantio.estados.uf}`
                                                : ''}
                                        </p>
                                        <p className="text-xs font-mono text-neutral-700">
                                            {selectedPlantio.latitude.toFixed(5)},{' '}
                                            {selectedPlantio.longitude.toFixed(5)}
                                        </p>
                                    </div>

                                    <div className="bg-forest-50/50 border border-forest-200 rounded-xl p-3.5 space-y-1.5">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-600">
                                            <Sprout size={13} />
                                            Dados do plantio
                                        </span>
                                        <p className="text-xs text-neutral-950">
                                            <strong>Bioma:</strong>{' '}
                                            {selectedPlantio.biomas_vizinhanca?.nome ||
                                                'Não informado'}
                                        </p>
                                        <p className="text-xs text-neutral-950 flex items-center gap-1">
                                            <Calendar size={12} className="text-forest-600" />
                                            <strong>Data do plantio:</strong>{' '}
                                            {formatDateBR(selectedPlantio.data_plantio)}
                                        </p>
                                    </div>
                                </div>

                                {selectedPlantio.observacoes && (
                                    <div className="bg-forest-50/50 border border-forest-200 rounded-xl p-4 text-sm text-neutral-950">
                                        <span className="text-xs font-semibold text-forest-900 block mb-1">
                                            Observações
                                        </span>
                                        <p className="whitespace-pre-wrap">
                                            {selectedPlantio.observacoes}
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="px-6 py-4 border-t border-forest-200 bg-white flex flex-wrap items-center justify-between gap-2">
                                {selectedPlantio.especie?.id ? (
                                    <Link
                                        to={`/catalogo/especie/${selectedPlantio.especie.id}`}
                                        onClick={() => setSelectedPlantio(null)}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-forest-200 text-forest-900 hover:bg-forest-50 transition-colors text-xs font-semibold"
                                    >
                                        Ver espécie no catálogo
                                        <ExternalLink size={13} />
                                    </Link>
                                ) : (
                                    <span />
                                )}

                                <button
                                    type="button"
                                    onClick={() => setSelectedPlantio(null)}
                                    className="px-5 py-2 rounded-full bg-forest-900 text-white hover:bg-forest-800 transition-colors text-xs font-bold cursor-pointer"
                                >
                                    Fechar
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            {/* Lightbox de fotos */}
            {lightbox &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80">
                        <button
                            type="button"
                            onClick={() => setLightbox(null)}
                            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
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
                                className="absolute left-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
                                aria-label="Foto anterior"
                            >
                                <ChevronLeft size={24} />
                            </button>
                        )}

                        <div className="max-w-4xl max-h-[85vh] flex flex-col items-center gap-3">
                            <img
                                src={lightbox.images[lightbox.index]?.url_imagem}
                                alt={`${lightbox.title} - foto ${lightbox.index + 1}`}
                                className="max-h-[78vh] max-w-full rounded-xl object-contain shadow-2xl border border-white/15"
                            />
                            <p className="text-xs text-white/90 font-medium">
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
                                className="absolute right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
                                aria-label="Próxima foto"
                            >
                                <ChevronRight size={24} />
                            </button>
                        )}
                    </div>,
                    document.body
                )}
        </div>
    );
}
