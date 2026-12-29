import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'react-leaflet-cluster/dist/assets/MarkerCluster.css';
import 'react-leaflet-cluster/dist/assets/MarkerCluster.Default.css';
import {
    Calendar,
    ExternalLink,
    Loader2,
    MapPin,
    Sprout,
    TreePine,
    User,
} from 'lucide-react';
import { BaseTileLayer } from './BaseTileLayer';
import {
    createClusterIcon,
    createDotIcon,
    SPECIMEN_DOT_COLOR,
} from '../../pages/landingpage/components/mapMarkerIcons';
import type { PlantioVizinhancaDetail } from '../../services/vizinhancaRepo';

export interface ReforestationMapProps {
    plantios: PlantioVizinhancaDetail[];
    loading?: boolean;
    showStatusBadge?: boolean;
    showCreatorName?: boolean;
    heightClass?: string;
    onSelectPlantio?: (plantio: PlantioVizinhancaDetail) => void;
    emptyMessage?: string;
}

const RJ_CENTER: [number, number] = [-22.85, -43.25];
const RJ_DEFAULT_ZOOM = 9;

interface StatusMeta {
    label: string;
    badgeClass: string;
    dotColor: string;
}

function getStatusMeta(status: string): StatusMeta {
    switch (status) {
        case 'aprovado':
            return {
                label: 'Aprovado',
                badgeClass: 'bg-forest-100 text-forest-900 border-forest-400',
                dotColor: SPECIMEN_DOT_COLOR,
            };
        case 'rejeitado':
            return {
                label: 'Rejeitado',
                badgeClass: 'bg-earth-200 text-earth-800 border-earth-600/40',
                dotColor: 'var(--color-earth-800)',
            };
        default:
            return {
                label: 'Pendente',
                badgeClass: 'bg-earth-50 text-earth-800 border-earth-200',
                dotColor: 'var(--color-earth-600)',
            };
    }
}

function formatPlantingDate(dateStr: string | null | undefined): string {
    if (!dateStr) return 'Data não informada';
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00` : dateStr;
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('pt-BR');
}

function MapController() {
    const map = useMap();

    useEffect(() => {
        map.invalidateSize();
        const timer = window.setTimeout(() => {
            map.invalidateSize();
        }, 150);
        return () => window.clearTimeout(timer);
    }, [map]);

    return null;
}

function FitBounds({ points }: { points: Array<{ latitude: number; longitude: number }> }) {
    const map = useMap();

    useEffect(() => {
        if (points.length > 0) {
            const bounds = L.latLngBounds(points.map((p) => [p.latitude, p.longitude]));
            map.fitBounds(bounds, { padding: [48, 48], maxZoom: 17 });
        } else {
            map.setView(RJ_CENTER, RJ_DEFAULT_ZOOM);
        }
    }, [points, map]);

    return null;
}

/**
 * Mapa compartilhado de reflorestamento para exibição de plantios do módulo Vizinhança Verde.
 */
export function ReforestationMap({
    plantios,
    loading = false,
    showStatusBadge = false,
    showCreatorName = false,
    heightClass = 'h-[520px]',
    onSelectPlantio,
    emptyMessage = 'Nenhum plantio com coordenadas encontrado para os filtros selecionados.',
}: ReforestationMapProps) {
    const [mapStyle, setMapStyle] = useState<'light' | 'satellite'>('light');

    const validPlantios = useMemo(
        () =>
            plantios.filter(
                (p) =>
                    typeof p.latitude === 'number' &&
                    Number.isFinite(p.latitude) &&
                    typeof p.longitude === 'number' &&
                    Number.isFinite(p.longitude)
            ),
        [plantios]
    );

    const boundsPoints = useMemo(
        () => validPlantios.map((p) => ({ latitude: p.latitude, longitude: p.longitude })),
        [validPlantios]
    );

    return (
        <div
            className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-forest-200 bg-white relative z-0`}
        >
            {/* Controles discretos de camada no canto superior direito */}
            <div className="absolute top-3 right-3 z-[400] inline-flex items-center bg-white/95 border border-gray-200 rounded-lg p-1 shadow-sm gap-1">
                <button
                    type="button"
                    onClick={() => setMapStyle('light')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        mapStyle === 'light'
                            ? 'bg-forest-900 text-white'
                            : 'text-neutral-700 hover:bg-forest-50'
                    }`}
                >
                    Mapa
                </button>
                <button
                    type="button"
                    onClick={() => setMapStyle('satellite')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        mapStyle === 'satellite'
                            ? 'bg-forest-900 text-white'
                            : 'text-neutral-700 hover:bg-forest-50'
                    }`}
                >
                    Satélite
                </button>
            </div>

            {/* Legenda compacta exibida apenas no modo administrativo com status */}
            {showStatusBadge && (
                <div className="absolute bottom-3 left-3 z-[400] bg-white/95 border border-gray-200 rounded-lg px-2.5 py-1.5 shadow-sm flex items-center gap-3 pointer-events-auto">
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-forest-600 border border-white shrink-0" />
                        <span className="text-[11px] font-medium text-neutral-700">Aprovado</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-earth-600 border border-white shrink-0" />
                        <span className="text-[11px] font-medium text-neutral-700">Pendente</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-earth-800 border border-white shrink-0" />
                        <span className="text-[11px] font-medium text-neutral-700">Rejeitado</span>
                    </div>
                </div>
            )}

            {/* Loading overlay */}
            {loading && (
                <div className="absolute inset-0 z-[500] flex items-center justify-center bg-white/80 backdrop-blur-[1px]">
                    <div className="flex flex-col items-center gap-2">
                        <Loader2 className="animate-spin text-forest-600" size={28} />
                        <span className="text-xs font-semibold text-forest-600">Carregando mapa...</span>
                    </div>
                </div>
            )}

            {/* Empty overlay */}
            {!loading && validPlantios.length === 0 && (
                <div className="absolute inset-0 z-[350] flex items-center justify-center bg-forest-900/5 pointer-events-none px-6">
                    <div className="bg-white border border-forest-200 rounded-xl px-5 py-3 shadow-sm text-xs sm:text-sm font-semibold text-forest-900 text-center max-w-md">
                        {emptyMessage}
                    </div>
                </div>
            )}

            <MapContainer
                center={RJ_CENTER}
                zoom={RJ_DEFAULT_ZOOM}
                maxZoom={22}
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom
            >
                <MapController />
                <FitBounds points={boundsPoints} />
                <BaseTileLayer style={mapStyle} />

                <MarkerClusterGroup iconCreateFunction={createClusterIcon} maxClusterRadius={50} spiderfyOnMaxZoom>
                    {validPlantios.map((plantio) => {
                        const statusMeta = getStatusMeta(plantio.status);
                        const dotColor = showStatusBadge ? statusMeta.dotColor : SPECIMEN_DOT_COLOR;
                        const firstPhoto =
                            plantio.plantios_vizinhanca_imagens[0]?.url_thumbnail ||
                            plantio.plantios_vizinhanca_imagens[0]?.url_imagem ||
                            null;
                        const locationText = [
                            plantio.bairro,
                            plantio.municipios?.nome
                                ? `${plantio.municipios.nome}${plantio.estados?.uf ? ` - ${plantio.estados.uf}` : ''}`
                                : plantio.estados?.uf || '',
                        ]
                            .filter(Boolean)
                            .join(', ');

                        return (
                            <Marker
                                key={plantio.id}
                                position={[plantio.latitude, plantio.longitude]}
                                icon={createDotIcon(dotColor)}
                            >
                                <Popup maxWidth={270} autoPan={false}>
                                    <div className="text-left font-sans w-[225px] space-y-2">
                                        <div className="relative w-full h-[110px] rounded-lg overflow-hidden bg-forest-50 border border-forest-100">
                                            {firstPhoto ? (
                                                <img
                                                    src={firstPhoto}
                                                    alt={plantio.especie?.nome_cientifico || 'Plantio registrado'}
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center">
                                                    <TreePine size={28} className="text-forest-400" />
                                                </div>
                                            )}

                                            {showStatusBadge && (
                                                <span
                                                    className={`absolute top-2 left-2 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
                                                >
                                                    {statusMeta.label}
                                                </span>
                                            )}
                                        </div>

                                        <div>
                                            <strong className="italic text-forest-900 text-sm block leading-tight">
                                                {plantio.especie?.nome_cientifico || 'Espécie não identificada'}
                                            </strong>
                                            {plantio.especie?.nome_popular && (
                                                <span className="text-xs text-neutral-700 block mt-0.5">
                                                    {plantio.especie.nome_popular}
                                                </span>
                                            )}
                                        </div>

                                        <div className="space-y-1 text-xs text-neutral-700">
                                            {plantio.biomas_vizinhanca?.nome && (
                                                <div className="flex items-start gap-1.5">
                                                    <Sprout size={13} className="text-forest-600 shrink-0 mt-0.5" />
                                                    <span>
                                                        <strong className="text-neutral-950">Bioma:</strong>{' '}
                                                        {plantio.biomas_vizinhanca.nome}
                                                    </span>
                                                </div>
                                            )}

                                            {locationText && (
                                                <div className="flex items-start gap-1.5">
                                                    <MapPin size={13} className="text-forest-600 shrink-0 mt-0.5" />
                                                    <span>{locationText}</span>
                                                </div>
                                            )}

                                            <div className="flex items-center gap-1.5">
                                                <Calendar size={13} className="text-forest-600 shrink-0" />
                                                <span>
                                                    <strong className="text-neutral-950">Plantio:</strong>{' '}
                                                    {formatPlantingDate(plantio.data_plantio)}
                                                </span>
                                            </div>

                                            {showCreatorName && plantio.created_by_name && (
                                                <div className="flex items-center gap-1.5">
                                                    <User size={13} className="text-forest-600 shrink-0" />
                                                    <span>
                                                        <strong className="text-neutral-950">Autor:</strong>{' '}
                                                        {plantio.created_by_name}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        {plantio.observacoes && (
                                            <p className="text-xs text-neutral-700 bg-neutral-100 border border-forest-100 rounded-lg p-2 line-clamp-3">
                                                {plantio.observacoes}
                                            </p>
                                        )}

                                        {onSelectPlantio ? (
                                            <button
                                                type="button"
                                                onClick={() => onSelectPlantio(plantio)}
                                                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest-900 text-white hover:bg-forest-800 transition-colors text-xs font-medium cursor-pointer"
                                            >
                                                Ver detalhes
                                            </button>
                                        ) : plantio.especie?.id ? (
                                            <a
                                                href={`/catalogo/especie/${plantio.especie.id}`}
                                                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest-50 border border-forest-200 text-forest-900 hover:bg-forest-100 transition-colors text-xs font-medium"
                                            >
                                                Ver espécie no catálogo
                                                <ExternalLink size={12} />
                                            </a>
                                        ) : null}
                                    </div>
                                </Popup>
                            </Marker>
                        );
                    })}
                </MarkerClusterGroup>
            </MapContainer>
        </div>
    );
}
