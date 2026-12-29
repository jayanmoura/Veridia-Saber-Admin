import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    Sprout,
    Plus,
    Search,
    Pencil,
    Trash2,
    MapPin,
    Calendar,
    CheckCircle2,
    Clock,
    AlertTriangle,
    Lock,
    Camera,
    TreePine,
} from 'lucide-react';
import { useAuth } from '../../contexts/authContext';
import { useToast } from '../../hooks/useToast';
import { vizinhancaRepo, type PlantioVizinhancaDetail } from '../../services/vizinhancaRepo';
import { PlantioFormModal } from '../../components/Modals/PlantioFormModal';
import { ConfirmDeleteModal } from '../../components/Modals/ConfirmDeleteModal';

type StatusFilter = 'todos' | 'pendente' | 'aprovado' | 'rejeitado';

function formatPlantioDate(dateStr: string): string {
    if (!dateStr) return '-';
    const datePart = dateStr.slice(0, 10);
    const parts = datePart.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function StatusBadge({ status }: { status: string }) {
    if (status === 'aprovado') {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                <CheckCircle2 size={13} />
                Aprovado (no mapa público)
            </span>
        );
    }
    if (status === 'rejeitado') {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                <AlertTriangle size={13} />
                Rejeitado
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
            <Clock size={13} />
            Em análise
        </span>
    );
}

export default function MeusPlantios() {
    const { session } = useAuth();
    const { showToast } = useToast();
    const [searchParams, setSearchParams] = useSearchParams();
    const userId = session?.user?.id;

    const [plantios, setPlantios] = useState<PlantioVizinhancaDetail[]>([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
    const [searchTerm, setSearchTerm] = useState('');

    // Form Modal state
    const [isFormOpen, setIsFormOpen] = useState(() => searchParams.get('action') === 'new');
    const [editingPlantio, setEditingPlantio] = useState<PlantioVizinhancaDetail | null>(null);

    // Delete Modal state
    const [deleteTarget, setDeleteTarget] = useState<PlantioVizinhancaDetail | null>(null);
    const [deleting, setDeleting] = useState(false);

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

    // Clear ?action=new after initial mount so refreshes do not re-trigger
    useEffect(() => {
        if (searchParams.get('action') === 'new') {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('action');
            setSearchParams(nextParams, { replace: true });
        }
    }, [searchParams, setSearchParams]);

    const handleOpenNew = () => {
        setEditingPlantio(null);
        setIsFormOpen(true);
    };

    const handleOpenEdit = (plantio: PlantioVizinhancaDetail) => {
        if (plantio.status === 'aprovado') return;
        setEditingPlantio(plantio);
        setIsFormOpen(true);
    };

    const handleCloseForm = () => {
        setIsFormOpen(false);
        setEditingPlantio(null);
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await vizinhancaRepo.deletePlantio(deleteTarget.id);
            showToast('Plantio excluído com sucesso.', 'success');
            setDeleteTarget(null);
            await fetchPlantios();
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Erro ao excluir plantio.';
            showToast(msg, 'error');
        } finally {
            setDeleting(false);
        }
    };

    const counts = useMemo(() => {
        return {
            todos: plantios.length,
            pendente: plantios.filter((p) => p.status === 'pendente').length,
            aprovado: plantios.filter((p) => p.status === 'aprovado').length,
            rejeitado: plantios.filter((p) => p.status === 'rejeitado').length,
        };
    }, [plantios]);

    const filteredPlantios = useMemo(() => {
        const cleanedSearch = searchTerm.trim().toLowerCase();
        return plantios.filter((plantio) => {
            if (statusFilter !== 'todos' && plantio.status !== statusFilter) {
                return false;
            }
            if (!cleanedSearch) return true;

            const fields = [
                plantio.especie?.nome_cientifico ?? '',
                plantio.especie?.nome_popular ?? '',
                plantio.municipios?.nome ?? '',
                plantio.estados?.uf ?? '',
                plantio.bairro ?? '',
                plantio.biomas_vizinhanca?.nome ?? '',
            ];

            return fields.some((field) => field.toLowerCase().includes(cleanedSearch));
        });
    }, [plantios, statusFilter, searchTerm]);

    const filterTabs: Array<{ key: StatusFilter; label: string; count: number }> = [
        { key: 'todos', label: 'Todos', count: counts.todos },
        { key: 'pendente', label: 'Pendente', count: counts.pendente },
        { key: 'aprovado', label: 'Aprovado', count: counts.aprovado },
        { key: 'rejeitado', label: 'Rejeitado', count: counts.rejeitado },
    ];

    return (
        <div className="space-y-6 animate-fade-in-up">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <Sprout className="text-forest-600" size={24} />
                        Meus Plantios
                    </h1>
                    <p className="text-gray-500">
                        Gerencie seus registros de mudas nativas enviadas ao programa Vizinhança Verde.
                    </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={handleOpenNew}
                        className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
                    >
                        <Plus size={18} />
                        Registrar Novo Plantio
                    </button>
                </div>
            </div>

            {/* Abas de status */}
            <div className="flex flex-wrap gap-3 border-b border-gray-200 pb-2">
                {filterTabs.map((tab) => {
                    const active = statusFilter === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setStatusFilter(tab.key)}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                                active
                                    ? 'bg-forest-100 text-forest-700'
                                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                            }`}
                        >
                            <span>{tab.label}</span>
                            <span
                                className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                    active
                                        ? 'bg-white text-forest-700'
                                        : 'bg-gray-100 text-gray-600'
                                }`}
                            >
                                {tab.count}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Busca */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <span className="text-sm text-gray-500">
                    Exibindo <strong className="text-gray-900">{filteredPlantios.length}</strong>{' '}
                    {filteredPlantios.length === 1 ? 'registro' : 'registros'}
                </span>

                <div className="relative w-full sm:w-80">
                    <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Buscar por espécie, município ou bairro..."
                        className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none"
                    />
                </div>
            </div>

            {/* Listing */}
            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {[1, 2, 3, 4].map((idx) => (
                        <div
                            key={idx}
                            className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 animate-pulse flex gap-4"
                        >
                            <div className="w-24 h-24 rounded-xl bg-gray-200 shrink-0" />
                            <div className="flex-1 space-y-2.5">
                                <div className="h-5 w-48 bg-gray-200 rounded" />
                                <div className="h-4 w-36 bg-gray-100 rounded" />
                                <div className="h-4 w-32 bg-gray-100 rounded" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : filteredPlantios.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center space-y-4">
                    <div className="w-16 h-16 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mx-auto">
                        <Sprout size={32} />
                    </div>
                    <div className="max-w-md mx-auto">
                        <h2 className="text-lg font-bold text-gray-900">
                            {plantios.length === 0
                                ? 'Você ainda não registrou nenhum plantio'
                                : 'Nenhum plantio encontrado para os filtros atuais'}
                        </h2>
                        <p className="text-sm text-gray-500 mt-1">
                            {plantios.length === 0
                                ? 'Clique em Registrar Novo Plantio para enviar sua primeira muda nativa para moderação.'
                                : 'Tente alterar o filtro de status ou o termo de busca.'}
                        </p>
                    </div>
                    {plantios.length === 0 && (
                        <button
                            type="button"
                            onClick={handleOpenNew}
                            className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
                        >
                            <Plus size={18} />
                            Registrar Novo Plantio
                        </button>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {filteredPlantios.map((plantio) => {
                        const firstImg = plantio.plantios_vizinhanca_imagens[0];
                        const thumbUrl =
                            firstImg?.url_micro ||
                            firstImg?.url_thumbnail ||
                            firstImg?.url_imagem ||
                            null;
                        const photoCount = plantio.plantios_vizinhanca_imagens.length;
                        const canModify =
                            plantio.status === 'pendente' || plantio.status === 'rejeitado';

                        const locationLabel = [
                            plantio.bairro,
                            plantio.municipios?.nome
                                ? `${plantio.municipios.nome}${plantio.estados?.uf ? ` - ${plantio.estados.uf}` : ''}`
                                : plantio.estados?.uf ?? '',
                        ]
                            .filter(Boolean)
                            .join(', ');

                        return (
                            <div
                                key={plantio.id}
                                className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex flex-col justify-between gap-4 hover:shadow-md transition-shadow"
                            >
                                <div className="flex flex-col sm:flex-row gap-4">
                                    {/* Thumbnail + Photo Counter */}
                                    <div className="relative w-full sm:w-28 h-40 sm:h-28 rounded-xl overflow-hidden border border-gray-200 bg-gray-50 shrink-0 flex items-center justify-center">
                                        {thumbUrl ? (
                                            <img
                                                src={thumbUrl}
                                                alt={plantio.especie?.nome_cientifico || 'Plantio'}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <Sprout size={28} className="text-forest-600" />
                                        )}
                                        <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-white text-[11px] font-semibold">
                                            <Camera size={11} />
                                            {photoCount}/3
                                        </span>
                                    </div>

                                    {/* Main info */}
                                    <div className="flex-1 min-w-0 space-y-2">
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h2 className="text-base font-bold italic text-gray-900 truncate">
                                                    {plantio.especie?.nome_cientifico ||
                                                        'Espécie não identificada'}
                                                </h2>
                                                {plantio.especie?.nome_popular && (
                                                    <p className="text-sm text-gray-500 truncate">
                                                        {plantio.especie.nome_popular}
                                                    </p>
                                                )}
                                            </div>
                                            <StatusBadge status={plantio.status} />
                                        </div>

                                        <div className="space-y-1 text-xs text-gray-500">
                                            {plantio.biomas_vizinhanca?.nome && (
                                                <div className="flex items-center gap-1.5">
                                                    <TreePine size={14} className="text-forest-600 shrink-0" />
                                                    <span>Bioma: {plantio.biomas_vizinhanca.nome}</span>
                                                </div>
                                            )}
                                            <div className="flex items-center gap-1.5">
                                                <MapPin size={14} className="text-forest-600 shrink-0" />
                                                <span className="truncate">{locationLabel}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <Calendar size={14} className="text-forest-600 shrink-0" />
                                                <span>Plantado em {formatPlantioDate(plantio.data_plantio)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Rejection reason */}
                                {plantio.status === 'rejeitado' && (
                                    <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-700 space-y-1">
                                        <p className="font-bold flex items-center gap-1.5">
                                            <AlertTriangle size={14} />
                                            Correção necessária
                                        </p>
                                        <p>
                                            {plantio.motivo_rejeicao ||
                                                'Nenhum motivo detalhado informado pela moderação.'}
                                        </p>
                                    </div>
                                )}

                                {/* Actions */}
                                <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                                    {canModify ? (
                                        <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
                                            <button
                                                type="button"
                                                onClick={() => handleOpenEdit(plantio)}
                                                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-forest-600 text-white hover:bg-forest-700 transition-colors text-xs font-medium cursor-pointer"
                                            >
                                                <Pencil size={14} />
                                                Editar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeleteTarget(plantio)}
                                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 transition-colors text-xs font-medium cursor-pointer"
                                            >
                                                <Trash2 size={14} />
                                                Excluir
                                            </button>
                                        </div>
                                    ) : (
                                        <div
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-gray-600 text-xs font-medium ml-auto"
                                            title="Plantio aprovado: edição bloqueada"
                                        >
                                            <Lock size={13} />
                                            Plantio aprovado: edição bloqueada
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Form Modal */}
            <PlantioFormModal
                isOpen={isFormOpen}
                onClose={handleCloseForm}
                onSaved={fetchPlantios}
                initialData={editingPlantio}
            />

            {/* Delete Confirmation Modal */}
            <ConfirmDeleteModal
                isOpen={Boolean(deleteTarget)}
                onClose={() => {
                    if (!deleting) setDeleteTarget(null);
                }}
                onConfirm={() => void handleConfirmDelete()}
                title="Excluir plantio?"
                itemName={
                    deleteTarget?.especie?.nome_cientifico ||
                    `Plantio #${deleteTarget?.id ?? ''}`
                }
                description="Todas as fotos e informações deste registro serão removidas permanentemente."
                loading={deleting}
            />
        </div>
    );
}
