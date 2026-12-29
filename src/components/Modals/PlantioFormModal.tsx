import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
    X,
    Search,
    Sprout,
    MapPin,
    Navigation,
    Upload,
    Trash2,
    Loader2,
    AlertTriangle,
    Check,
    Calendar,
    Image as ImageIcon,
    TreePine,
} from 'lucide-react';
import { BaseTileLayer } from '../Maps/BaseTileLayer';
import { useAuth } from '../../contexts/authContext';
import { useToast } from '../../hooks/useToast';
import { uploadFile } from '../../utils/storage';
import { compressImage, compressForListing } from '../../utils/imageCompressor';
import {
    vizinhancaRepo,
    type BiomaWithSpeciesCount,
    type CatalogSpeciesItem,
    type EstadoRow,
    type MunicipioRow,
    type PlantioImagemRow,
    type PlantioVizinhancaDetail,
} from '../../services/vizinhancaRepo';

export interface PlantioFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSaved: () => void | Promise<void>;
    initialData?: PlantioVizinhancaDetail | null;
}

interface SelectedSpeciesSummary {
    id: string;
    nome_cientifico: string;
    nome_popular: string | null;
    familia_nome: string | null;
}

interface PendingPhoto {
    id: string;
    file: File;
    previewUrl: string;
}

interface MapFocus {
    center: [number, number];
    zoom: number;
    seq: number;
}

const MAX_FOTOS = 3;
const DEFAULT_CENTER: [number, number] = [-14.235, -51.9253];
const DEFAULT_ZOOM = 4;

const PLANTIO_MARKER_ICON = L.divIcon({
    className: 'bg-transparent border-0',
    html: '<div class="w-5 h-5 -ml-2.5 -mt-2.5 rounded-full bg-forest-600 border-2 border-white shadow-md ring-4 ring-forest-400/50"></div>',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
});

function getTodayLocalIso(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof Error && err.message) return err.message;
    if (typeof err === 'object' && err !== null && 'message' in err) {
        const msg = (err as { message?: unknown }).message;
        if (typeof msg === 'string' && msg.trim()) return msg;
    }
    return fallback;
}

function MapClickHandler({ onSelect }: { onSelect: (lat: number, lng: number) => void }) {
    useMapEvents({
        click(event) {
            onSelect(event.latlng.lat, event.latlng.lng);
        },
    });
    return null;
}

function MapController({ focus }: { focus: MapFocus }) {
    const map = useMap();
    const lastSeqRef = useRef<number>(-1);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            map.invalidateSize();
        }, 120);
        return () => window.clearTimeout(timer);
    }, [map]);

    useEffect(() => {
        if (focus.seq !== lastSeqRef.current) {
            lastSeqRef.current = focus.seq;
            map.setView(focus.center, focus.zoom, { animate: true });
        }
    }, [map, focus]);

    return null;
}

function PlantioFormModalContent({
    onClose,
    onSaved,
    initialData,
}: Omit<PlantioFormModalProps, 'isOpen'>) {
    const { session } = useAuth();
    const { showToast } = useToast();

    const [persistedPlantioId, setPersistedPlantioId] = useState<number | null>(initialData?.id ?? null);
    const [loadingInitial, setLoadingInitial] = useState(true);
    const [saving, setSaving] = useState(false);

    // Reference lists
    const [biomas, setBiomas] = useState<BiomaWithSpeciesCount[]>([]);
    const [estados, setEstados] = useState<EstadoRow[]>([]);
    const [municipios, setMunicipios] = useState<MunicipioRow[]>([]);
    const [loadingMunicipios, setLoadingMunicipios] = useState(false);

    // Species search
    const [speciesSearch, setSpeciesSearch] = useState('');
    const [catalogResults, setCatalogResults] = useState<CatalogSpeciesItem[]>([]);
    const [searchingSpecies, setSearchingSpecies] = useState(false);
    const [selectedSpecies, setSelectedSpecies] = useState<SelectedSpeciesSummary | null>(() =>
        initialData?.especie
            ? {
                  id: initialData.especie.id,
                  nome_cientifico: initialData.especie.nome_cientifico,
                  nome_popular: initialData.especie.nome_popular,
                  familia_nome: null,
              }
            : null
    );

    // Form fields
    const [biomaId, setBiomaId] = useState<string>(() =>
        initialData?.bioma_id ? String(initialData.bioma_id) : ''
    );
    const [estadoId, setEstadoId] = useState<string>(() =>
        initialData?.estado_id ? String(initialData.estado_id) : ''
    );
    const [municipioId, setMunicipioId] = useState<string>(() =>
        initialData?.municipio_id ? String(initialData.municipio_id) : ''
    );
    const [bairro, setBairro] = useState<string>(() => initialData?.bairro ?? '');
    const [latInput, setLatInput] = useState<string>(() =>
        initialData ? String(initialData.latitude) : ''
    );
    const [lngInput, setLngInput] = useState<string>(() =>
        initialData ? String(initialData.longitude) : ''
    );
    const [dataPlantio, setDataPlantio] = useState<string>(() =>
        initialData?.data_plantio ? initialData.data_plantio.slice(0, 10) : getTodayLocalIso()
    );
    const [observacoes, setObservacoes] = useState<string>(() => initialData?.observacoes ?? '');

    // Map focus & GPS
    const [locatingGps, setLocatingGps] = useState(false);
    const [mapFocus, setMapFocus] = useState<MapFocus>(() =>
        initialData
            ? { center: [initialData.latitude, initialData.longitude], zoom: 15, seq: 0 }
            : { center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM, seq: 0 }
    );

    // Photos (existing + pending)
    const [fotosExistentes, setFotosExistentes] = useState<PlantioImagemRow[]>(
        () => initialData?.plantios_vizinhanca_imagens ?? []
    );
    const [deletingFotoId, setDeletingFotoId] = useState<string | null>(null);
    const [novasFotos, setNovasFotos] = useState<PendingPhoto[]>([]);
    const pendingPhotosRef = useRef<PendingPhoto[]>([]);

    useEffect(() => {
        pendingPhotosRef.current = novasFotos;
    }, [novasFotos]);

    // Revoke all pending preview object URLs on unmount
    useEffect(() => {
        return () => {
            for (const photo of pendingPhotosRef.current) {
                URL.revokeObjectURL(photo.previewUrl);
            }
        };
    }, []);

    // Close on Escape key
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !saving) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose, saving]);

    // Load initial catalogs (biomas, estados, initial species, and municipios if editing)
    useEffect(() => {
        let cancelled = false;
        const initialEstadoId = initialData?.estado_id;

        async function loadInitialData() {
            try {
                const [biomasData, estadosData, speciesData, municipiosData] = await Promise.all([
                    vizinhancaRepo.listBiomas(true),
                    vizinhancaRepo.listEstados(),
                    vizinhancaRepo.searchCatalogSpecies('', 30),
                    initialEstadoId
                        ? vizinhancaRepo.listMunicipiosByEstado(initialEstadoId)
                        : Promise.resolve<MunicipioRow[]>([]),
                ]);

                if (cancelled) return;
                setBiomas(biomasData);
                setEstados(estadosData);
                setCatalogResults(speciesData);
                setMunicipios(municipiosData);
            } catch (err) {
                if (!cancelled) {
                    showToast(getErrorMessage(err, 'Erro ao carregar dados do formulário.'), 'error');
                }
            } finally {
                if (!cancelled) {
                    setLoadingInitial(false);
                }
            }
        }

        void loadInitialData();
        return () => {
            cancelled = true;
        };
    }, [initialData?.estado_id, showToast]);

    // Dynamic species search (debounced)
    const isFirstSearchRunRef = useRef(true);
    useEffect(() => {
        if (isFirstSearchRunRef.current) {
            isFirstSearchRunRef.current = false;
            return;
        }

        let cancelled = false;
        const timer = window.setTimeout(async () => {
            setSearchingSpecies(true);
            try {
                const results = await vizinhancaRepo.searchCatalogSpecies(speciesSearch, 30);
                if (!cancelled) {
                    setCatalogResults(results);
                }
            } catch (err) {
                if (!cancelled) {
                    showToast(getErrorMessage(err, 'Erro ao buscar espécies no catálogo.'), 'error');
                }
            } finally {
                if (!cancelled) {
                    setSearchingSpecies(false);
                }
            }
        }, 250);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [speciesSearch, showToast]);

    const handleEstadoChange = async (nextEstadoId: string) => {
        setEstadoId(nextEstadoId);
        setMunicipioId('');
        if (!nextEstadoId) {
            setMunicipios([]);
            return;
        }

        setLoadingMunicipios(true);
        try {
            const list = await vizinhancaRepo.listMunicipiosByEstado(Number(nextEstadoId));
            setMunicipios(list);
        } catch (err) {
            showToast(getErrorMessage(err, 'Erro ao carregar municípios.'), 'error');
            setMunicipios([]);
        } finally {
            setLoadingMunicipios(false);
        }
    };

    const handleUseCurrentLocation = () => {
        if (!('geolocation' in navigator)) {
            showToast('Geolocalização não é suportada por este navegador.', 'error');
            return;
        }

        setLocatingGps(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                setLatInput(lat.toFixed(6));
                setLngInput(lng.toFixed(6));
                setMapFocus((prev) => ({
                    center: [lat, lng],
                    zoom: 16,
                    seq: prev.seq + 1,
                }));
                setLocatingGps(false);
                showToast('Localização atual preenchida com sucesso.', 'success');
            },
            (geoError) => {
                setLocatingGps(false);
                if (geoError.code === geoError.PERMISSION_DENIED) {
                    showToast('Permissão de localização negada. Clique no mapa ou informe as coordenadas.', 'error');
                } else if (geoError.code === geoError.TIMEOUT) {
                    showToast('Tempo esgotado ao obter sua localização. Tente novamente.', 'error');
                } else {
                    showToast('Não foi possível obter sua localização atual.', 'error');
                }
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    const handleMapClick = useCallback((lat: number, lng: number) => {
        setLatInput(lat.toFixed(6));
        setLngInput(lng.toFixed(6));
    }, []);

    const handleSelectSpecies = (sp: CatalogSpeciesItem) => {
        setSelectedSpecies({
            id: sp.id,
            nome_cientifico: sp.nome_cientifico,
            nome_popular: sp.nome_popular,
            familia_nome: sp.familia?.familia_nome ?? null,
        });
    };

    const totalFotos = fotosExistentes.length + novasFotos.length;

    const handleAddPhotos = (event: React.ChangeEvent<HTMLInputElement>) => {
        const fileList = event.target.files;
        if (!fileList || fileList.length === 0) return;

        const remainingSlots = MAX_FOTOS - totalFotos;
        if (remainingSlots <= 0) {
            showToast(`Limite máximo de ${MAX_FOTOS} fotos atingido.`, 'info');
            event.target.value = '';
            return;
        }

        const pickedFiles = Array.from(fileList);
        const validImages = pickedFiles.filter((file) => file.type.startsWith('image/'));
        if (validImages.length < pickedFiles.length) {
            showToast('Alguns arquivos ignorados por não serem imagens válidas.', 'info');
        }

        const filesToAdd = validImages.slice(0, remainingSlots);
        if (validImages.length > remainingSlots) {
            showToast(`Você pode adicionar no máximo mais ${remainingSlots} foto(s).`, 'info');
        }

        const nextEntries: PendingPhoto[] = filesToAdd.map((file, idx) => ({
            id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 8)}`,
            file,
            previewUrl: URL.createObjectURL(file),
        }));

        setNovasFotos((prev) => [...prev, ...nextEntries]);
        event.target.value = '';
    };

    const handleRemovePendingPhoto = (photoId: string) => {
        setNovasFotos((prev) => {
            const target = prev.find((item) => item.id === photoId);
            if (target) {
                URL.revokeObjectURL(target.previewUrl);
            }
            return prev.filter((item) => item.id !== photoId);
        });
    };

    const handleDeleteExistingPhoto = async (img: PlantioImagemRow) => {
        setDeletingFotoId(img.id);
        try {
            await vizinhancaRepo.deletePlantioImagem(img.id);
            setFotosExistentes((prev) => prev.filter((item) => item.id !== img.id));
            showToast('Foto removida com sucesso.', 'success');
            await onSaved();
        } catch (err) {
            showToast(getErrorMessage(err, 'Erro ao remover foto.'), 'error');
        } finally {
            setDeletingFotoId(null);
        }
    };

    const parsedLat = latInput.trim() === '' ? NaN : Number(latInput);
    const parsedLng = lngInput.trim() === '' ? NaN : Number(lngInput);
    const hasValidCoords =
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLng >= -180 &&
        parsedLng <= 180;

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();

        const userId = session?.user?.id;
        if (!userId) {
            showToast('Sessão expirada. Faça login novamente.', 'error');
            return;
        }

        if (!selectedSpecies) {
            showToast('Selecione a espécie nativa plantada.', 'error');
            return;
        }
        if (!estadoId) {
            showToast('Selecione o estado.', 'error');
            return;
        }
        if (!municipioId) {
            showToast('Selecione o município.', 'error');
            return;
        }
        if (!bairro.trim()) {
            showToast('Informe o bairro do plantio.', 'error');
            return;
        }
        if (!hasValidCoords) {
            showToast('Informe coordenadas GPS válidas (clique no mapa ou use sua localização).', 'error');
            return;
        }
        if (!dataPlantio) {
            showToast('Informe a data do plantio.', 'error');
            return;
        }
        if (totalFotos < 1) {
            showToast('Adicione pelo menos 1 foto do plantio antes de salvar.', 'error');
            return;
        }

        setSaving(true);
        let currentPlantioId = persistedPlantioId;

        try {
            const commonPayload = {
                especie_id: selectedSpecies.id,
                bioma_id: biomaId ? Number(biomaId) : null,
                estado_id: Number(estadoId),
                municipio_id: Number(municipioId),
                bairro: bairro.trim(),
                latitude: parsedLat,
                longitude: parsedLng,
                data_plantio: dataPlantio,
                observacoes: observacoes.trim() || null,
            };

            if (currentPlantioId !== null) {
                await vizinhancaRepo.updatePlantio(currentPlantioId, {
                    ...commonPayload,
                    ...(initialData?.status === 'rejeitado'
                        ? { status: 'pendente', motivo_rejeicao: null }
                        : {}),
                });
            } else {
                const created = await vizinhancaRepo.createPlantio({
                    ...commonPayload,
                    created_by: userId,
                    status: 'pendente',
                });
                currentPlantioId = created.id;
                setPersistedPlantioId(created.id);
            }
        } catch (err) {
            setSaving(false);
            showToast(getErrorMessage(err, 'Erro ao salvar os dados do plantio.'), 'error');
            return;
        }

        // Upload pending photos
        if (novasFotos.length > 0 && currentPlantioId !== null) {
            const nextOrderBase = fotosExistentes.reduce(
                (max, img) => (img.ordem >= max ? img.ordem + 1 : max),
                0
            );
            const uploadedIds = new Set<string>();
            const newlySavedRows: PlantioImagemRow[] = [];

            try {
                for (let idx = 0; idx < novasFotos.length; idx++) {
                    const photo = novasFotos[idx];
                    const [thumbFile, microFile] = await Promise.all([
                        compressImage(photo.file, 1200, 0.85),
                        compressForListing(photo.file),
                    ]);

                    const timestamp = Date.now();
                    const basePath = `vizinhanca-verde/${userId}/${currentPlantioId}/${timestamp}_${idx}`;

                    const [urlOriginal, urlThumbnail, urlMicro] = await Promise.all([
                        uploadFile('arquivos-gerais', `${basePath}_original.jpg`, photo.file),
                        uploadFile('arquivos-gerais', `${basePath}_thumbnail.jpg`, thumbFile),
                        uploadFile('arquivos-gerais', `${basePath}_micro.jpg`, microFile),
                    ]);

                    const savedImg = await vizinhancaRepo.addPlantioImagem({
                        plantio_id: currentPlantioId,
                        url_imagem: urlOriginal,
                        url_thumbnail: urlThumbnail,
                        url_micro: urlMicro,
                        tamanho_original: photo.file.size,
                        tamanho_thumbnail: thumbFile.size,
                        tamanho_micro: microFile.size,
                        ordem: nextOrderBase + idx,
                    });

                    uploadedIds.add(photo.id);
                    newlySavedRows.push(savedImg);
                    URL.revokeObjectURL(photo.previewUrl);
                }
            } catch (err) {
                if (newlySavedRows.length > 0) {
                    setFotosExistentes((prev) => [...prev, ...newlySavedRows]);
                    setNovasFotos((prev) => prev.filter((item) => !uploadedIds.has(item.id)));
                }
                setSaving(false);
                showToast(
                    `Plantio salvo, mas falhou o envio de foto: ${getErrorMessage(err, 'tente enviar novamente.')}`,
                    'error'
                );
                await onSaved();
                return;
            }
        }

        setSaving(false);
        showToast(
            initialData ? 'Plantio atualizado e enviado para análise.' : 'Plantio registrado com sucesso!',
            'success'
        );
        await onSaved();
        onClose();
    };

    const isEditing = Boolean(initialData);
    const isRejected = initialData?.status === 'rejeitado';

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
            <div
                className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
                role="dialog"
                aria-modal="true"
                aria-labelledby="plantio-modal-title"
            >
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-100 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-forest-50 text-forest-600">
                            <Sprout size={20} />
                        </div>
                        <div>
                            <h2 id="plantio-modal-title" className="text-xl font-bold text-gray-900">
                                {isEditing ? 'Editar Registro de Plantio' : 'Registrar Novo Plantio'}
                            </h2>
                            <p className="text-xs text-gray-500">
                                Preencha os dados da muda nativa, localização GPS e fotos do plantio.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="text-gray-400 hover:text-gray-600 transition-colors cursor-pointer disabled:opacity-50"
                        aria-label="Fechar modal"
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Body */}
                <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        {loadingInitial ? (
                            <div className="py-12 flex flex-col items-center justify-center gap-3 text-gray-500">
                                <Loader2 size={28} className="animate-spin text-forest-600" />
                                <span className="text-sm">Carregando catálogo de espécies e localidades...</span>
                            </div>
                        ) : (
                            <>
                                {/* Rejection banner */}
                                {isRejected && (
                                    <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-red-700">
                                        <AlertTriangle size={20} className="shrink-0 mt-0.5" />
                                        <div className="space-y-1 text-sm">
                                            <p className="font-bold">Ajuste solicitado pela moderação</p>
                                            <p>
                                                <span className="font-semibold">Motivo: </span>
                                                {initialData?.motivo_rejeicao || 'Motivo não especificado.'}
                                            </p>
                                            <p className="text-xs text-red-600">
                                                Ao salvar as correções, este registro retornará automaticamente para a fila de moderação (Pendente).
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {/* Espécie Nativa */}
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">
                                        Espécie nativa *
                                    </label>

                                    {selectedSpecies && (
                                        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-forest-50 border border-emerald-200 rounded-lg">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <Check size={16} className="text-forest-600 shrink-0" />
                                                <div className="min-w-0">
                                                    <span className="text-sm font-bold italic text-gray-900 truncate block">
                                                        {selectedSpecies.nome_cientifico}
                                                    </span>
                                                    <span className="text-xs text-gray-600 block truncate">
                                                        {selectedSpecies.nome_popular || 'Sem nome popular'}
                                                        {selectedSpecies.familia_nome
                                                            ? ` | Família ${selectedSpecies.familia_nome}`
                                                            : ''}
                                                    </span>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedSpecies(null)}
                                                className="text-xs font-medium text-forest-700 hover:text-forest-800 px-2 py-1 rounded-md hover:bg-forest-100 transition-colors shrink-0 cursor-pointer"
                                            >
                                                Trocar
                                            </button>
                                        </div>
                                    )}

                                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2.5">
                                        <div className="relative">
                                            <Search
                                                size={16}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                                            />
                                            <input
                                                type="text"
                                                value={speciesSearch}
                                                onChange={(e) => setSpeciesSearch(e.target.value)}
                                                placeholder="Buscar espécie por nome científico ou popular..."
                                                className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none"
                                            />
                                        </div>

                                        {searchingSpecies ? (
                                            <div className="py-4 flex items-center justify-center gap-2 text-xs text-gray-500">
                                                <Loader2 size={15} className="animate-spin text-forest-600" />
                                                Buscando espécies...
                                            </div>
                                        ) : catalogResults.length === 0 ? (
                                            <p className="text-xs text-gray-500 text-center py-3">
                                                Nenhuma espécie encontrada para este termo.
                                            </p>
                                        ) : (
                                            <div className="max-h-44 overflow-y-auto divide-y divide-gray-100 bg-white border border-gray-200 rounded-lg">
                                                {catalogResults.map((sp) => {
                                                    const isSelected = selectedSpecies?.id === sp.id;
                                                    return (
                                                        <button
                                                            key={sp.id}
                                                            type="button"
                                                            onClick={() => handleSelectSpecies(sp)}
                                                            className={`w-full text-left px-3 py-2.5 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                                                                isSelected
                                                                    ? 'bg-forest-50'
                                                                    : 'hover:bg-gray-50'
                                                            }`}
                                                        >
                                                            <div className="min-w-0">
                                                                <span className="text-sm font-medium italic text-gray-900 block truncate">
                                                                    {sp.nome_cientifico}
                                                                </span>
                                                                <div className="flex flex-wrap items-center gap-x-2 text-xs">
                                                                    <span className="text-gray-500">
                                                                        {sp.nome_popular || 'Sem nome popular'}
                                                                    </span>
                                                                    {sp.familia?.familia_nome && (
                                                                        <span className="text-gray-600 font-medium">
                                                                            ({sp.familia.familia_nome})
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            <span
                                                                className={`text-xs font-medium px-2.5 py-0.5 rounded-full shrink-0 ${
                                                                    isSelected
                                                                        ? 'bg-forest-600 text-white'
                                                                        : 'bg-gray-100 text-gray-700'
                                                                }`}
                                                            >
                                                                {isSelected ? 'Selecionada' : 'Selecionar'}
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Bioma & Data */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label
                                            htmlFor="plantio-bioma"
                                            className="block text-sm font-medium text-gray-700 mb-1"
                                        >
                                            Bioma (opcional)
                                        </label>
                                        <div className="relative">
                                            <TreePine
                                                size={16}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 text-forest-600 pointer-events-none"
                                            />
                                            <select
                                                id="plantio-bioma"
                                                value={biomaId}
                                                onChange={(e) => setBiomaId(e.target.value)}
                                                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                            >
                                                <option value="">Não informado</option>
                                                {biomas.map((b) => (
                                                    <option key={b.id} value={b.id}>
                                                        {b.nome}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="plantio-data"
                                            className="block text-sm font-medium text-gray-700 mb-1"
                                        >
                                            Data do plantio *
                                        </label>
                                        <div className="relative">
                                            <Calendar
                                                size={16}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 text-forest-600 pointer-events-none"
                                            />
                                            <input
                                                id="plantio-data"
                                                type="date"
                                                value={dataPlantio}
                                                onChange={(e) => setDataPlantio(e.target.value)}
                                                required
                                                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Localidade (Estado, Município, Bairro) */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label
                                            htmlFor="plantio-estado"
                                            className="block text-sm font-medium text-gray-700 mb-1"
                                        >
                                            Estado *
                                        </label>
                                        <select
                                            id="plantio-estado"
                                            value={estadoId}
                                            onChange={(e) => void handleEstadoChange(e.target.value)}
                                            required
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                        >
                                            <option value="">Selecione...</option>
                                            {estados.map((est) => (
                                                <option key={est.id} value={est.id}>
                                                    {est.nome} ({est.uf})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="plantio-municipio"
                                            className="block text-sm font-medium text-gray-700 mb-1"
                                        >
                                            Município *
                                        </label>
                                        <select
                                            id="plantio-municipio"
                                            value={municipioId}
                                            onChange={(e) => setMunicipioId(e.target.value)}
                                            disabled={!estadoId || loadingMunicipios}
                                            required
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none disabled:opacity-60 disabled:bg-gray-50"
                                        >
                                            <option value="">
                                                {loadingMunicipios
                                                    ? 'Carregando...'
                                                    : estadoId
                                                      ? 'Selecione...'
                                                      : 'Escolha o estado'}
                                            </option>
                                            {municipios.map((mun) => (
                                                <option key={mun.id} value={mun.id}>
                                                    {mun.nome}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="plantio-bairro"
                                            className="block text-sm font-medium text-gray-700 mb-1"
                                        >
                                            Bairro *
                                        </label>
                                        <input
                                            id="plantio-bairro"
                                            type="text"
                                            value={bairro}
                                            onChange={(e) => setBairro(e.target.value)}
                                            placeholder="Ex: Jardim Botânico"
                                            required
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none"
                                        />
                                    </div>
                                </div>

                                {/* Localização GPS + Mini-mapa */}
                                <div className="space-y-3 bg-gray-50 border border-gray-200 rounded-xl p-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-1.5">
                                                <MapPin size={16} className="text-forest-600" />
                                                Localização GPS *
                                            </h3>
                                            <p className="text-xs text-gray-500">
                                                Use sua localização atual, informe as coordenadas ou clique no ponto exato do mapa.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleUseCurrentLocation}
                                            disabled={locatingGps}
                                            className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-3.5 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm text-xs font-medium shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60"
                                        >
                                            {locatingGps ? (
                                                <Loader2 size={14} className="animate-spin" />
                                            ) : (
                                                <Navigation size={14} />
                                            )}
                                            Usar minha localização atual
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label
                                                htmlFor="plantio-lat"
                                                className="block text-xs font-medium text-gray-700 mb-1"
                                            >
                                                Latitude *
                                            </label>
                                            <input
                                                id="plantio-lat"
                                                type="number"
                                                step="any"
                                                min={-90}
                                                max={90}
                                                value={latInput}
                                                onChange={(e) => setLatInput(e.target.value)}
                                                placeholder="Ex: -23.550520"
                                                required
                                                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label
                                                htmlFor="plantio-lng"
                                                className="block text-xs font-medium text-gray-700 mb-1"
                                            >
                                                Longitude *
                                            </label>
                                            <input
                                                id="plantio-lng"
                                                type="number"
                                                step="any"
                                                min={-180}
                                                max={180}
                                                value={lngInput}
                                                onChange={(e) => setLngInput(e.target.value)}
                                                placeholder="Ex: -46.633308"
                                                required
                                                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none"
                                            />
                                        </div>
                                    </div>

                                    <div className="h-60 w-full rounded-xl overflow-hidden border border-gray-200 relative z-0">
                                        <MapContainer
                                            center={mapFocus.center}
                                            zoom={mapFocus.zoom}
                                            maxZoom={19}
                                            style={{ height: '100%', width: '100%' }}
                                        >
                                            <BaseTileLayer style="light" />
                                            <MapController focus={mapFocus} />
                                            <MapClickHandler onSelect={handleMapClick} />
                                            {hasValidCoords && (
                                                <Marker
                                                    position={[parsedLat, parsedLng]}
                                                    icon={PLANTIO_MARKER_ICON}
                                                />
                                            )}
                                        </MapContainer>
                                    </div>
                                </div>

                                {/* Observações */}
                                <div>
                                    <label
                                        htmlFor="plantio-obs"
                                        className="block text-sm font-medium text-gray-700 mb-1"
                                    >
                                        Observações (opcional)
                                    </label>
                                    <textarea
                                        id="plantio-obs"
                                        rows={3}
                                        value={observacoes}
                                        onChange={(e) => setObservacoes(e.target.value)}
                                        placeholder="Descreva condições do solo, distância de poste/fiação, uso de tutoramento, proteção da muda etc."
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none"
                                    />
                                </div>

                                {/* Fotos do plantio (1 a 3) */}
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700">
                                                Fotos do plantio *
                                            </label>
                                            <p className="text-xs text-gray-500">
                                                Envie de 1 a 3 fotos da muda plantada e do entorno.
                                            </p>
                                        </div>
                                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-forest-100 text-forest-700">
                                            ({totalFotos}/3 fotos)
                                        </span>
                                    </div>

                                    {(fotosExistentes.length > 0 || novasFotos.length > 0) && (
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            {fotosExistentes.map((img, idx) => (
                                                <div
                                                    key={img.id}
                                                    className="relative group rounded-xl overflow-hidden border border-gray-200 bg-gray-50 aspect-[4/3]"
                                                >
                                                    <img
                                                        src={img.url_thumbnail || img.url_imagem}
                                                        alt={`Foto salva ${idx + 1}`}
                                                        className="w-full h-full object-cover"
                                                    />
                                                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] font-medium">
                                                        Salva
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleDeleteExistingPhoto(img)}
                                                        disabled={deletingFotoId === img.id || saving}
                                                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-red-600/90 text-white hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
                                                        title="Remover foto salva"
                                                    >
                                                        {deletingFotoId === img.id ? (
                                                            <Loader2 size={14} className="animate-spin" />
                                                        ) : (
                                                            <Trash2 size={14} />
                                                        )}
                                                    </button>
                                                </div>
                                            ))}

                                            {novasFotos.map((photo, idx) => (
                                                <div
                                                    key={photo.id}
                                                    className="relative group rounded-xl overflow-hidden border border-forest-500 bg-gray-50 aspect-[4/3]"
                                                >
                                                    <img
                                                        src={photo.previewUrl}
                                                        alt={`Nova foto ${idx + 1}`}
                                                        className="w-full h-full object-cover"
                                                    />
                                                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-forest-600/90 text-white text-[11px] font-medium">
                                                        Nova
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemovePendingPhoto(photo.id)}
                                                        disabled={saving}
                                                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-red-600/90 text-white hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
                                                        title="Remover foto selecionada"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <label
                                        className={`flex flex-col items-center justify-center py-5 px-4 border-2 border-dashed rounded-xl transition-colors text-center ${
                                            totalFotos >= MAX_FOTOS || saving
                                                ? 'border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed'
                                                : 'border-gray-300 bg-gray-50 hover:border-forest-500 hover:bg-forest-50/40 cursor-pointer'
                                        }`}
                                    >
                                        <div className="w-10 h-10 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mb-2">
                                            {totalFotos >= MAX_FOTOS ? (
                                                <ImageIcon size={20} />
                                            ) : (
                                                <Upload size={20} />
                                            )}
                                        </div>
                                        <span className="text-sm font-medium text-gray-700">
                                            {totalFotos >= MAX_FOTOS
                                                ? 'Limite de 3 fotos atingido'
                                                : 'Clique para selecionar fotos do plantio'}
                                        </span>
                                        <span className="text-xs text-gray-500 mt-0.5">
                                            {totalFotos >= MAX_FOTOS
                                                ? 'Remova uma foto acima se desejar substituir.'
                                                : `PNG, JPG ou WebP (restam ${MAX_FOTOS - totalFotos} de ${MAX_FOTOS})`}
                                        </span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            disabled={totalFotos >= MAX_FOTOS || saving}
                                            onChange={handleAddPhotos}
                                            className="hidden"
                                        />
                                    </label>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex items-center justify-end gap-3 shrink-0">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={saving}
                            className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving || loadingInitial}
                            className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                            {saving ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    Salvando...
                                </>
                            ) : (
                                <>
                                    <Check size={16} />
                                    {isEditing ? 'Salvar Alterações' : 'Registrar Plantio'}
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}

export function PlantioFormModal({
    isOpen,
    onClose,
    onSaved,
    initialData = null,
}: PlantioFormModalProps) {
    if (!isOpen) return null;

    return (
        <PlantioFormModalContent
            key={initialData?.id ?? 'new'}
            onClose={onClose}
            onSaved={onSaved}
            initialData={initialData}
        />
    );
}
