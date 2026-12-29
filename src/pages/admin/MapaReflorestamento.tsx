import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    Calendar,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Filter,
    MapPin,
    RefreshCw,
    RotateCcw,
    Search,
    Sprout,
    TreePine,
    User,
    X,
    XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/authContext';
import { useToast } from '../../hooks/useToast';
import { ReforestationMap } from '../../components/Maps/ReforestationMap';
import {
    vizinhancaRepo,
    type BiomaWithSpeciesCount,
    type EstadoRow,
    type MunicipioRow,
    type PlantioImagemRow,
    type PlantioVizinhancaDetail,
} from '../../services/vizinhancaRepo';

interface LightboxState {
    images: PlantioImagemRow[];
    index: number;
    title: string;
}

function formatDateBR(dateStr: string | null | undefined): string {
    if (!dateStr) return 'Não informada';
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00` : dateStr;
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('pt-BR');
}

function getStatusBadge(status: string): { label: string; className: string } {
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

export default function MapaReflorestamento() {
    const { session, profile } = useAuth();
    const { showToast } = useToast();

    const userId = session?.user?.id;
    const isGlobalAdmin =
        profile?.role === 'Curador Mestre' || profile?.role === 'Coordenador Científico';

    const [plantios, setPlantios] = useState<PlantioVizinhancaDetail[]>([]);
    const [biomas, setBiomas] = useState<BiomaWithSpeciesCount[]>([]);
    const [estados, setEstados] = useState<EstadoRow[]>([]);
    const [municipios, setMunicipios] = useState<MunicipioRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMunicipios, setLoadingMunicipios] = useState(false);

    // Filtros
    const [selectedEstadoId, setSelectedEstadoId] = useState('');
    const [selectedMunicipioId, setSelectedMunicipioId] = useState('');
    const [selectedBairro, setSelectedBairro] = useState('');
    const [selectedBiomaId, setSelectedBiomaId] = useState('');
    const [speciesSearch, setSpeciesSearch] = useState('');
    const [onlyMyPlantios, setOnlyMyPlantios] = useState(false);

    // Modal de detalhes e lightbox
    const [selectedPlantio, setSelectedPlantio] = useState<PlantioVizinhancaDetail | null>(null);
    const [lightbox, setLightbox] = useState<LightboxState | null>(null);

    const loadData = useCallback(async () => {
        if (!profile) return;
        setLoading(true);
        try {
            const [plantiosData, biomasData, estadosData] = await Promise.all([
                vizinhancaRepo.listPlantios({ includeCreatorNames: isGlobalAdmin }),
                vizinhancaRepo.listBiomas(false),
                vizinhancaRepo.listEstados(),
            ]);
            setPlantios(plantiosData);
            setBiomas(biomasData);
            setEstados(estadosData);
        } catch (err) {
            console.error('Erro ao carregar mapa de reflorestamento:', err);
            showToast('Erro ao carregar dados do Mapa de Reflorestamento.', 'error');
        } finally {
            setLoading(false);
        }
    }, [profile, isGlobalAdmin, showToast]);

    useEffect(() => {
        if (profile) {
            void loadData();
        }
    }, [profile, loadData]);

    useEffect(() => {
        if (!selectedEstadoId) {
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

    const handleEstadoChange = (value: string) => {
        setSelectedEstadoId(value);
        setSelectedMunicipioId('');
        setSelectedBairro('');
        if (!value) {
            setMunicipios([]);
        }
    };

    const handleMunicipioChange = (value: string) => {
        setSelectedMunicipioId(value);
        setSelectedBairro('');
    };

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

    const filteredPlantios = useMemo(() => {
        const cleanedSearch = speciesSearch.trim().toLowerCase();
        return plantios.filter((p) => {
            if (onlyMyPlantios && userId && p.created_by !== userId) return false;
            if (selectedEstadoId && p.estado_id !== Number(selectedEstadoId)) return false;
            if (selectedMunicipioId && p.municipio_id !== Number(selectedMunicipioId)) return false;
            if (selectedBairro && p.bairro.trim().toLowerCase() !== selectedBairro) return false;
            if (selectedBiomaId && p.bioma_id !== Number(selectedBiomaId)) return false;
            if (cleanedSearch) {
                const sci = (p.especie?.nome_cientifico ?? '').toLowerCase();
                const pop = (p.especie?.nome_popular ?? '').toLowerCase();
                if (!sci.includes(cleanedSearch) && !pop.includes(cleanedSearch)) {
                    return false;
                }
            }
            return true;
        });
    }, [
        plantios,
        onlyMyPlantios,
        userId,
        selectedEstadoId,
        selectedMunicipioId,
        selectedBairro,
        selectedBiomaId,
        speciesSearch,
    ]);

    const hasActiveFilters = Boolean(
        selectedEstadoId ||
            selectedMunicipioId ||
            selectedBairro ||
            selectedBiomaId ||
            speciesSearch.trim() ||
            onlyMyPlantios
    );

    const handleClearFilters = () => {
        setSelectedEstadoId('');
        setSelectedMunicipioId('');
        setSelectedBairro('');
        setSelectedBiomaId('');
        setSpeciesSearch('');
        setOnlyMyPlantios(false);
        setMunicipios([]);
    };

    const openLightbox = (images: PlantioImagemRow[], index: number, title: string) => {
        if (images.length === 0) return;
        setLightbox({ images, index, title });
    };

    return (
        <div className="space-y-6 animate-fade-in-up">
            {/* Cabeçalho */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <TreePine className="text-forest-600" size={24} />
                        Mapa de Reflorestamento
                    </h1>
                    <p className="text-gray-500">
                        Explore as árvores nativas plantadas e acompanhe o avanço do projeto por estado, município, bairro e bioma.
                    </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={() => void loadData()}
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                        Atualizar
                    </button>
                </div>
            </div>

            {/* Painel de filtros */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                        <Filter size={16} className="text-forest-600" />
                        <span>Filtros do Mapa</span>
                        <span className="text-xs font-normal text-gray-500">
                            ({filteredPlantios.length} {filteredPlantios.length === 1 ? 'registro' : 'registros'})
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        {userId && (
                            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-300 bg-white cursor-pointer select-none hover:bg-gray-50 transition-colors">
                                <input
                                    type="checkbox"
                                    checked={onlyMyPlantios}
                                    onChange={(e) => setOnlyMyPlantios(e.target.checked)}
                                    className="w-4 h-4 accent-forest-600 rounded cursor-pointer"
                                />
                                <span className="text-xs font-medium text-gray-700">
                                    Apenas meus plantios
                                </span>
                            </label>
                        )}

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleClearFilters}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors cursor-pointer"
                            >
                                <RotateCcw size={13} />
                                Limpar filtros
                            </button>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {/* Estado */}
                    <div className="space-y-1">
                        <label htmlFor="mapa-filtro-estado" className="block text-xs font-medium text-gray-700">
                            Estado
                        </label>
                        <select
                            id="mapa-filtro-estado"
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
                    <div className="space-y-1">
                        <label htmlFor="mapa-filtro-municipio" className="block text-xs font-medium text-gray-700">
                            Município
                        </label>
                        <select
                            id="mapa-filtro-municipio"
                            value={selectedMunicipioId}
                            onChange={(e) => handleMunicipioChange(e.target.value)}
                            disabled={!selectedEstadoId || loadingMunicipios}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none disabled:opacity-50 disabled:bg-gray-50"
                        >
                            <option value="">
                                {loadingMunicipios
                                    ? 'Carregando...'
                                    : selectedEstadoId
                                      ? 'Todos os municípios'
                                      : 'Selecione o estado'}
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
                    <div className="space-y-1">
                        <label htmlFor="mapa-filtro-bairro" className="block text-xs font-medium text-gray-700">
                            Bairro
                        </label>
                        <select
                            id="mapa-filtro-bairro"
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
                    <div className="space-y-1">
                        <label htmlFor="mapa-filtro-bioma" className="block text-xs font-medium text-gray-700">
                            Bioma
                        </label>
                        <select
                            id="mapa-filtro-bioma"
                            value={selectedBiomaId}
                            onChange={(e) => setSelectedBiomaId(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                        >
                            <option value="">Todos os biomas</option>
                            {biomas.map((bioma) => (
                                <option key={bioma.id} value={String(bioma.id)}>
                                    {bioma.nome}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Busca por espécie */}
                    <div className="space-y-1">
                        <label htmlFor="mapa-filtro-especie" className="block text-xs font-medium text-gray-700">
                            Buscar espécie
                        </label>
                        <div className="relative">
                            <Search
                                size={15}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                            />
                            <input
                                id="mapa-filtro-especie"
                                type="text"
                                value={speciesSearch}
                                onChange={(e) => setSpeciesSearch(e.target.value)}
                                placeholder="Nome científico ou popular..."
                                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Mapa de Reflorestamento */}
            <ReforestationMap
                plantios={filteredPlantios}
                loading={loading}
                showStatusBadge
                showCreatorName={isGlobalAdmin}
                onSelectPlantio={setSelectedPlantio}
            />

            {/* Modal de Detalhes do Plantio */}
            {selectedPlantio &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
                        <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                            <div className="p-6 border-b border-gray-100 flex items-center justify-between gap-4">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2 mb-1">
                                        {(() => {
                                            const badge = getStatusBadge(selectedPlantio.status);
                                            return (
                                                <span
                                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.className}`}
                                                >
                                                    {selectedPlantio.status === 'aprovado' && (
                                                        <CheckCircle2 size={12} />
                                                    )}
                                                    {selectedPlantio.status === 'rejeitado' && (
                                                        <XCircle size={12} />
                                                    )}
                                                    {selectedPlantio.status === 'pendente' && (
                                                        <Clock size={12} />
                                                    )}
                                                    {badge.label}
                                                </span>
                                            );
                                        })()}
                                    </div>
                                    <h3 className="text-xl font-bold italic text-gray-900 truncate">
                                        {selectedPlantio.especie?.nome_cientifico ||
                                            'Espécie não identificada'}
                                    </h3>
                                    {selectedPlantio.especie?.nome_popular && (
                                        <p className="text-xs text-gray-500">
                                            {selectedPlantio.especie.nome_popular}
                                        </p>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedPlantio(null)}
                                    className="text-gray-400 hover:text-gray-600 cursor-pointer shrink-0"
                                    aria-label="Fechar"
                                >
                                    <X size={22} />
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto space-y-5">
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
                                                                'Registro de plantio'
                                                        )
                                                    }
                                                    className="h-36 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 hover:opacity-90 transition-opacity cursor-pointer"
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
                                    <div className="h-28 rounded-lg border border-gray-200 bg-gray-50 flex flex-col items-center justify-center text-gray-400">
                                        <TreePine size={26} />
                                        <span className="text-xs mt-1">Sem fotos anexadas</span>
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                    <div className="bg-gray-50 border border-gray-100 rounded-lg p-3.5 space-y-1.5">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                                            <MapPin size={13} className="text-forest-600" />
                                            Localização
                                        </span>
                                        <p className="font-medium text-gray-900">
                                            {selectedPlantio.bairro}
                                            {selectedPlantio.municipios?.nome
                                                ? `, ${selectedPlantio.municipios.nome}`
                                                : ''}
                                            {selectedPlantio.estados?.uf
                                                ? ` - ${selectedPlantio.estados.uf}`
                                                : ''}
                                        </p>
                                        <p className="text-xs font-mono text-gray-500">
                                            {selectedPlantio.latitude.toFixed(5)},{' '}
                                            {selectedPlantio.longitude.toFixed(5)}
                                        </p>
                                    </div>

                                    <div className="bg-gray-50 border border-gray-100 rounded-lg p-3.5 space-y-1.5">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                                            <Sprout size={13} className="text-forest-600" />
                                            Informações do Plantio
                                        </span>
                                        <p className="text-xs text-gray-800">
                                            <strong>Bioma:</strong>{' '}
                                            {selectedPlantio.biomas_vizinhanca?.nome ||
                                                'Não informado'}
                                        </p>
                                        <p className="text-xs text-gray-800 flex items-center gap-1">
                                            <Calendar size={12} className="text-forest-600" />
                                            <strong>Data do plantio:</strong>{' '}
                                            {formatDateBR(selectedPlantio.data_plantio)}
                                        </p>
                                        {isGlobalAdmin && selectedPlantio.created_by_name && (
                                            <p className="text-xs text-gray-800 flex items-center gap-1">
                                                <User size={12} className="text-forest-600" />
                                                <strong>Colaborador:</strong>{' '}
                                                {selectedPlantio.created_by_name}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {selectedPlantio.observacoes && (
                                    <div className="bg-gray-50 border border-gray-100 rounded-lg p-4 text-sm text-gray-800">
                                        <span className="text-xs font-semibold text-gray-700 block mb-1">
                                            Observações
                                        </span>
                                        <p className="whitespace-pre-wrap">
                                            {selectedPlantio.observacoes}
                                        </p>
                                    </div>
                                )}

                                {selectedPlantio.motivo_rejeicao && (
                                    <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-xs text-red-700">
                                        <strong>Motivo da rejeição:</strong>{' '}
                                        {selectedPlantio.motivo_rejeicao}
                                    </div>
                                )}
                            </div>

                            <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => setSelectedPlantio(null)}
                                    className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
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
        </div>
    );
}
