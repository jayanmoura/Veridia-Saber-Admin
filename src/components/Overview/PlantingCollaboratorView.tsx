import { useState, useEffect, useCallback } from 'react';
import { NavLink } from 'react-router-dom';
import {
    Sprout,
    MapPinned,
    Plus,
    CheckCircle2,
    Clock,
    AlertTriangle,
    ArrowRight,
    MapPin,
    Calendar,
} from 'lucide-react';
import { useAuth } from '../../contexts/authContext';
import { useToast } from '../../hooks/useToast';
import { StatCard } from '../../components/Dashboard/StatCard';
import { vizinhancaRepo, type PlantioVizinhancaDetail } from '../../services/vizinhancaRepo';
import { PlantioFormModal } from '../Modals/PlantioFormModal';

function formatPlantioDate(dateStr: string): string {
    if (!dateStr) return '-';
    const datePart = dateStr.slice(0, 10);
    const parts = datePart.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getStatusBadge(status: string) {
    if (status === 'aprovado') {
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                <CheckCircle2 size={12} />
                Aprovado
            </span>
        );
    }
    if (status === 'rejeitado') {
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                <AlertTriangle size={12} />
                Rejeitado
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
            <Clock size={12} />
            Pendente
        </span>
    );
}

/**
 * Painel inicial do Colaborador de Plantio (Vizinhanca Verde).
 */
export function PlantingCollaboratorView() {
    const { session, profile } = useAuth();
    const { showToast } = useToast();
    const userId = session?.user?.id;

    const [plantios, setPlantios] = useState<PlantioVizinhancaDetail[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const fetchPlantios = useCallback(async () => {
        if (!userId) {
            setPlantios([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const list = await vizinhancaRepo.listPlantios({ createdBy: userId });
            setPlantios(list);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Erro ao carregar seus plantios.';
            showToast(msg, 'error');
        } finally {
            setLoading(false);
        }
    }, [userId, showToast]);

    useEffect(() => {
        void fetchPlantios();
    }, [fetchPlantios]);

    const aprovadosCount = plantios.filter((p) => p.status === 'aprovado').length;
    const pendentesCount = plantios.filter((p) => p.status === 'pendente').length;
    const rejeitadosCount = plantios.filter((p) => p.status === 'rejeitado').length;
    const recentPlantios = plantios.slice(0, 5);

    return (
        <div className="space-y-8 animate-fade-in-up">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">
                    Painel do Colaborador de Plantio
                </h1>
                <p className="text-gray-500">
                    {profile?.full_name ? `Olá, ${profile.full_name}. ` : ''}
                    Registre mudas nativas plantadas no programa Vizinhança Verde e acompanhe a moderação.
                </p>
            </div>

            {/* 3 Metric Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <StatCard
                    title="Plantios Aprovados"
                    value={aprovadosCount}
                    icon={CheckCircle2}
                    color="emerald"
                    loading={loading}
                />
                <StatCard
                    title="Em Análise"
                    value={pendentesCount}
                    icon={Clock}
                    color="amber"
                    loading={loading}
                />
                <StatCard
                    title="Precisam de Ajuste"
                    value={rejeitadosCount}
                    icon={AlertTriangle}
                    color="orange"
                    loading={loading}
                />
            </div>

            {/* 2 Quick Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <button
                    type="button"
                    onClick={() => setIsModalOpen(true)}
                    className="bg-forest-600 hover:bg-forest-700 text-white p-6 rounded-xl shadow-sm transition-colors flex items-center gap-4 text-left group cursor-pointer"
                >
                    <div className="p-3.5 rounded-xl bg-white/20 group-hover:bg-white/30 transition-colors shrink-0">
                        <Plus size={26} />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold">Registrar Novo Plantio</h2>
                        <p className="text-sm text-forest-100 mt-0.5">
                            Envie fotos, espécie nativa e coordenadas GPS de uma nova muda.
                        </p>
                    </div>
                </button>

                <NavLink
                    to="/mapa-reflorestamento"
                    className="bg-white hover:bg-gray-50 border border-gray-100 text-gray-900 p-6 rounded-xl shadow-sm hover:shadow-md transition-all flex items-center gap-4 group"
                >
                    <div className="p-3.5 rounded-xl bg-blue-50 text-blue-600 shrink-0">
                        <MapPinned size={26} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h2 className="text-lg font-bold text-gray-900">Abrir Mapa de Reflorestamento</h2>
                        <p className="text-sm text-gray-500 mt-0.5">
                            Explore os plantios aprovados na rede Vizinhança Verde.
                        </p>
                    </div>
                    <ArrowRight
                        size={20}
                        className="text-gray-400 group-hover:text-forest-600 group-hover:translate-x-1 transition-all shrink-0"
                    />
                </NavLink>
            </div>

            {/* Recent Plantios */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-6 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                        <Sprout size={20} className="text-forest-600" />
                        <h2 className="text-lg font-bold text-gray-800">Meus Plantios Recentes</h2>
                    </div>
                    <NavLink
                        to="/meus-plantios"
                        className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap self-start sm:self-auto"
                    >
                        Ver todos
                        <ArrowRight size={15} />
                    </NavLink>
                </div>

                {loading ? (
                    <div className="p-6 space-y-4">
                        {[1, 2, 3].map((idx) => (
                            <div
                                key={idx}
                                className="flex items-center gap-4 p-3 rounded-xl bg-gray-50 animate-pulse"
                            >
                                <div className="w-14 h-14 rounded-lg bg-gray-200 shrink-0" />
                                <div className="flex-1 space-y-2">
                                    <div className="h-4 w-48 bg-gray-200 rounded" />
                                    <div className="h-3 w-36 bg-gray-100 rounded" />
                                </div>
                                <div className="h-6 w-20 bg-gray-200 rounded-full" />
                            </div>
                        ))}
                    </div>
                ) : recentPlantios.length === 0 ? (
                    <div className="p-10 text-center space-y-3">
                        <div className="w-14 h-14 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mx-auto">
                            <Sprout size={28} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-gray-900">
                                Nenhum plantio registrado ainda
                            </h3>
                            <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
                                Registre sua primeira muda nativa para contribuir com o mapa comunitário de arborização.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(true)}
                            className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
                        >
                            <Plus size={16} />
                            Registrar Novo Plantio
                        </button>
                    </div>
                ) : (
                    <div className="divide-y divide-gray-100">
                        {recentPlantios.map((plantio) => {
                            const firstImg = plantio.plantios_vizinhanca_imagens[0];
                            const thumbUrl =
                                firstImg?.url_micro ||
                                firstImg?.url_thumbnail ||
                                firstImg?.url_imagem ||
                                null;
                            const locationParts = [
                                plantio.bairro,
                                plantio.municipios?.nome
                                    ? `${plantio.municipios.nome}${plantio.estados?.uf ? ` - ${plantio.estados.uf}` : ''}`
                                    : plantio.estados?.uf ?? '',
                            ].filter(Boolean);

                            return (
                                <div
                                    key={plantio.id}
                                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50 transition-colors"
                                >
                                    <div className="flex items-start gap-4 min-w-0">
                                        {thumbUrl ? (
                                            <img
                                                src={thumbUrl}
                                                alt={plantio.especie?.nome_cientifico || 'Foto do plantio'}
                                                className="w-14 h-14 rounded-lg object-cover border border-gray-200 shrink-0"
                                            />
                                        ) : (
                                            <div className="w-14 h-14 rounded-lg bg-forest-50 text-forest-600 border border-gray-200 flex items-center justify-center shrink-0">
                                                <Sprout size={22} />
                                            </div>
                                        )}

                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                                <span className="font-bold italic text-gray-900 text-sm">
                                                    {plantio.especie?.nome_cientifico || 'Espécie não identificada'}
                                                </span>
                                                {plantio.especie?.nome_popular && (
                                                    <span className="text-xs text-gray-500">
                                                        ({plantio.especie.nome_popular})
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                                                <span className="inline-flex items-center gap-1">
                                                    <MapPin size={13} className="text-forest-600 shrink-0" />
                                                    {locationParts.join(', ')}
                                                </span>
                                                <span className="inline-flex items-center gap-1">
                                                    <Calendar size={13} className="text-forest-600 shrink-0" />
                                                    {formatPlantioDate(plantio.data_plantio)}
                                                </span>
                                            </div>

                                            {plantio.status === 'rejeitado' && plantio.motivo_rejeicao && (
                                                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 mt-1">
                                                    <span className="font-semibold">Motivo da rejeição: </span>
                                                    {plantio.motivo_rejeicao}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                                        {getStatusBadge(plantio.status)}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <PlantioFormModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSaved={fetchPlantios}
            />
        </div>
    );
}
