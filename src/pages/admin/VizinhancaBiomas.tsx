import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    TreePine,
    Plus,
    Pencil,
    Trash2,
    Eye,
    EyeOff,
    Save,
    X,
    Upload,
    Image as ImageIcon,
    Search,
    Check,
    Loader2,
    Sprout,
    AlertCircle,
    BookOpen,
    Scale,
    Info,
} from 'lucide-react';
import RichTextEditor from '../../components/RichTextEditor';
import { ConfirmDeleteModal } from '../../components/Modals/ConfirmDeleteModal';
import { useToast } from '../../hooks/useToast';
import { useAuth } from '../../contexts/authContext';
import { uploadFile, replaceImageCleanup } from '../../utils/storage';
import { compressImage } from '../../utils/imageCompressor';
import {
    vizinhancaRepo,
    type BiomaWithSpeciesCount,
    type BiomaEspecieWithDetails,
    type CatalogSpeciesItem,
    type UpsertBiomaEspecieInput,
} from '../../services/vizinhancaRepo';

type EditorTab = 'geral' | 'plantio' | 'legislacao' | 'especies';
type PorteOption = 'pequeno' | 'medio' | 'grande' | '';

interface BiomaFormState {
    nome: string;
    slug: string;
    resumo: string;
    ordem: number;
    publicado: boolean;
    imagem_capa: string | null;
    como_plantar: string;
    cuidados_plantio: string;
    legislacao_orientacoes: string;
    bibliografia: string;
}

interface SpeciesLinkDraft {
    id?: number;
    especie_id: string;
    especie: CatalogSpeciesItem | null;
    porte: PorteOption;
    tipo_raiz: string;
    adequada_calcada: boolean;
    adequada_sob_fiacao: boolean;
    distancia_minima_poste: string;
    recomendacao_plantio: string;
    ordem: number;
}

function slugifyText(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function sanitizeFileName(name: string): string {
    return name.replace(/[^a-zA-Z0-9.-]/g, '_');
}

const PORTE_LABELS: Record<string, string> = {
    pequeno: 'Pequeno porte',
    medio: 'Médio porte',
    grande: 'Grande porte',
};

const EMPTY_FORM: BiomaFormState = {
    nome: '',
    slug: '',
    resumo: '',
    ordem: 10,
    publicado: false,
    imagem_capa: null,
    como_plantar: '',
    cuidados_plantio: '',
    legislacao_orientacoes: '',
    bibliografia: '',
};

export default function VizinhancaBiomas() {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const { profile } = useAuth();

    const [biomas, setBiomas] = useState<BiomaWithSpeciesCount[]>([]);
    const [loading, setLoading] = useState(true);
    const [togglingId, setTogglingId] = useState<number | null>(null);

    // Editor Modal state
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingBiomaId, setEditingBiomaId] = useState<number | null>(null);
    const [activeTab, setActiveTab] = useState<EditorTab>('geral');
    const [formData, setFormData] = useState<BiomaFormState>(EMPTY_FORM);
    const [slugEditedManually, setSlugEditedManually] = useState(false);
    const [initialCoverUrl, setInitialCoverUrl] = useState<string | null>(null);
    const [coverFile, setCoverFile] = useState<File | null>(null);
    const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
    const [loadingEditor, setLoadingEditor] = useState(false);
    const [saving, setSaving] = useState(false);

    // Species tab state
    const [linkedSpecies, setLinkedSpecies] = useState<SpeciesLinkDraft[]>([]);
    const [speciesSearch, setSpeciesSearch] = useState('');
    const [catalogResults, setCatalogResults] = useState<CatalogSpeciesItem[]>([]);
    const [catalogTotalCount, setCatalogTotalCount] = useState<number | null>(null);
    const [searchingSpecies, setSearchingSpecies] = useState(false);
    const [selectedSpeciesForForm, setSelectedSpeciesForForm] = useState<CatalogSpeciesItem | null>(null);
    const [editingSpeciesDraftId, setEditingSpeciesDraftId] = useState<string | null>(null);
    const [speciesForm, setSpeciesForm] = useState<{
        porte: PorteOption;
        tipo_raiz: string;
        adequada_calcada: boolean;
        adequada_sob_fiacao: boolean;
        distancia_minima_poste: string;
        recomendacao_plantio: string;
        ordem: number;
    }>({
        porte: 'medio',
        tipo_raiz: '',
        adequada_calcada: true,
        adequada_sob_fiacao: false,
        distancia_minima_poste: '',
        recomendacao_plantio: '',
        ordem: 10,
    });
    const [savingSpeciesLink, setSavingSpeciesLink] = useState(false);
    const [deletingSpeciesKey, setDeletingSpeciesKey] = useState<string | null>(null);

    // Delete Modal state
    const [deleteTarget, setDeleteTarget] = useState<BiomaWithSpeciesCount | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const fetchBiomas = useCallback(async () => {
        setLoading(true);
        try {
            const list = await vizinhancaRepo.listBiomas(false);
            setBiomas(list);
        } catch (err) {
            const error = err as { message?: string };
            showToast(error.message || 'Erro ao carregar biomas.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        fetchBiomas();
    }, [fetchBiomas]);

    // Revoke local object URL when preview changes
    useEffect(() => {
        return () => {
            if (coverPreviewUrl && coverPreviewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(coverPreviewUrl);
            }
        };
    }, [coverPreviewUrl]);

    const loadCatalogSpecies = useCallback(async (term: string) => {
        setSearchingSpecies(true);
        try {
            const [items, total] = await Promise.all([
                vizinhancaRepo.searchCatalogSpecies(term, 20),
                vizinhancaRepo.countCatalogSpecies(),
            ]);
            setCatalogResults(items);
            setCatalogTotalCount(total);
        } catch (err) {
            const error = err as { message?: string };
            showToast(error.message || 'Erro ao buscar espécies do catálogo.', 'error');
        } finally {
            setSearchingSpecies(false);
        }
    }, [showToast]);

    useEffect(() => {
        if (!isEditorOpen || activeTab !== 'especies') return;
        const timer = setTimeout(() => {
            loadCatalogSpecies(speciesSearch);
        }, 250);
        return () => clearTimeout(timer);
    }, [isEditorOpen, activeTab, speciesSearch, loadCatalogSpecies]);

    const resetSpeciesSubform = () => {
        setSelectedSpeciesForForm(null);
        setEditingSpeciesDraftId(null);
        setSpeciesForm({
            porte: 'medio',
            tipo_raiz: '',
            adequada_calcada: true,
            adequada_sob_fiacao: false,
            distancia_minima_poste: '',
            recomendacao_plantio: '',
            ordem: (linkedSpecies.length + 1) * 10,
        });
    };

    const openNewModal = () => {
        setEditingBiomaId(null);
        setActiveTab('geral');
        setFormData({
            ...EMPTY_FORM,
            ordem: (biomas.length + 1) * 10,
        });
        setSlugEditedManually(false);
        setInitialCoverUrl(null);
        setCoverFile(null);
        setCoverPreviewUrl(null);
        setLinkedSpecies([]);
        setSpeciesSearch('');
        resetSpeciesSubform();
        setIsEditorOpen(true);
    };

    const mapDetailSpeciesToDraft = (item: BiomaEspecieWithDetails): SpeciesLinkDraft => ({
        id: item.id,
        especie_id: item.especie_id,
        especie: item.especie,
        porte: (item.porte as PorteOption) ?? '',
        tipo_raiz: item.tipo_raiz ?? '',
        adequada_calcada: item.adequada_calcada,
        adequada_sob_fiacao: item.adequada_sob_fiacao,
        distancia_minima_poste: item.distancia_minima_poste ?? '',
        recomendacao_plantio: item.recomendacao_plantio ?? '',
        ordem: item.ordem,
    });

    const openEditModal = async (bioma: BiomaWithSpeciesCount) => {
        setEditingBiomaId(bioma.id);
        setActiveTab('geral');
        setSlugEditedManually(true);
        setCoverFile(null);
        setCoverPreviewUrl(null);
        setSpeciesSearch('');
        setIsEditorOpen(true);
        setLoadingEditor(true);

        try {
            const detail = await vizinhancaRepo.getBiomaById(bioma.id);
            setFormData({
                nome: detail.nome,
                slug: detail.slug,
                resumo: detail.resumo ?? '',
                ordem: detail.ordem,
                publicado: detail.publicado,
                imagem_capa: detail.imagem_capa,
                como_plantar: detail.como_plantar ?? '',
                cuidados_plantio: detail.cuidados_plantio ?? '',
                legislacao_orientacoes: detail.legislacao_orientacoes ?? '',
                bibliografia: detail.bibliografia ?? '',
            });
            setInitialCoverUrl(detail.imagem_capa);
            setLinkedSpecies(detail.bioma_especies.map(mapDetailSpeciesToDraft));
            resetSpeciesSubform();
        } catch (err) {
            const error = err as { message?: string };
            showToast(error.message || 'Erro ao carregar detalhes do bioma.', 'error');
            setIsEditorOpen(false);
        } finally {
            setLoadingEditor(false);
        }
    };

    const closeEditor = () => {
        if (saving) return;
        setIsEditorOpen(false);
        setCoverFile(null);
        setCoverPreviewUrl(null);
    };

    const handleNameChange = (nome: string) => {
        setFormData((prev) => ({
            ...prev,
            nome,
            slug: !editingBiomaId && !slugEditedManually ? slugifyText(nome) : prev.slug,
        }));
    };

    const handleSlugChange = (value: string) => {
        setSlugEditedManually(true);
        setFormData((prev) => ({
            ...prev,
            slug: slugifyText(value),
        }));
    };

    const handleCoverSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            showToast('Selecione um arquivo de imagem válido.', 'error');
            return;
        }
        if (coverPreviewUrl && coverPreviewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(coverPreviewUrl);
        }
        setCoverFile(file);
        setCoverPreviewUrl(URL.createObjectURL(file));
        event.target.value = '';
    };

    const handleRemoveCover = () => {
        if (coverPreviewUrl && coverPreviewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(coverPreviewUrl);
        }
        setCoverFile(null);
        setCoverPreviewUrl(null);
        setFormData((prev) => ({ ...prev, imagem_capa: null }));
    };

    const handleSaveBioma = async () => {
        const trimmedName = formData.nome.trim();
        const trimmedSlug = slugifyText(formData.slug || formData.nome);

        if (!trimmedName) {
            showToast('Informe o nome do bioma.', 'error');
            setActiveTab('geral');
            return;
        }
        if (!trimmedSlug) {
            showToast('Informe um slug válido para o bioma.', 'error');
            setActiveTab('geral');
            return;
        }

        setSaving(true);
        try {
            let finalCoverUrl = formData.imagem_capa;

            if (coverFile) {
                let fileToUpload: File = coverFile;
                try {
                    fileToUpload = await compressImage(coverFile, 1400, 0.85);
                } catch {
                    fileToUpload = coverFile;
                }
                const cleanName = sanitizeFileName(fileToUpload.name);
                const storagePath = `vizinhanca-verde/biomas/${Date.now()}_${cleanName}`;
                finalCoverUrl = await uploadFile('imagens_conteudo', storagePath, fileToUpload);
            }

            const payload = {
                nome: trimmedName,
                slug: trimmedSlug,
                resumo: formData.resumo.trim() || null,
                ordem: Number.isFinite(formData.ordem) ? formData.ordem : 10,
                publicado: formData.publicado,
                imagem_capa: finalCoverUrl,
                como_plantar: formData.como_plantar.trim() || null,
                cuidados_plantio: formData.cuidados_plantio.trim() || null,
                legislacao_orientacoes: formData.legislacao_orientacoes.trim() || null,
                bibliografia: formData.bibliografia.trim() || null,
            };

            if (editingBiomaId) {
                await vizinhancaRepo.updateBioma(editingBiomaId, payload);
            } else {
                const created = await vizinhancaRepo.createBioma({
                    ...payload,
                    created_by: profile?.id ?? null,
                });

                if (linkedSpecies.length > 0) {
                    for (const sp of linkedSpecies) {
                        const input: UpsertBiomaEspecieInput = {
                            bioma_id: created.id,
                            especie_id: sp.especie_id,
                            porte: sp.porte || null,
                            tipo_raiz: sp.tipo_raiz.trim() || null,
                            adequada_calcada: sp.adequada_calcada,
                            adequada_sob_fiacao: sp.adequada_sob_fiacao,
                            distancia_minima_poste: sp.distancia_minima_poste.trim() || null,
                            recomendacao_plantio: sp.recomendacao_plantio.trim() || null,
                            ordem: sp.ordem,
                        };
                        await vizinhancaRepo.upsertBiomaEspecie(input);
                    }
                }
            }

            if (initialCoverUrl && initialCoverUrl !== finalCoverUrl) {
                try {
                    await replaceImageCleanup([initialCoverUrl], [finalCoverUrl]);
                } catch (cleanupErr) {
                    console.warn('Falha ao limpar capa antiga do storage:', cleanupErr);
                }
            }

            showToast(editingBiomaId ? 'Bioma atualizado com sucesso.' : 'Bioma criado com sucesso.', 'success');
            setIsEditorOpen(false);
            setCoverFile(null);
            setCoverPreviewUrl(null);
            await fetchBiomas();
        } catch (err) {
            const error = err as { message?: string };
            showToast(error.message || 'Erro ao salvar bioma.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleTogglePublicado = async (bioma: BiomaWithSpeciesCount) => {
        setTogglingId(bioma.id);
        try {
            const nextPublished = !bioma.publicado;
            await vizinhancaRepo.updateBioma(bioma.id, { publicado: nextPublished });
            setBiomas((prev) =>
                prev.map((item) =>
                    item.id === bioma.id ? { ...item, publicado: nextPublished } : item
                )
            );
            showToast(nextPublished ? 'Bioma publicado no aplicativo.' : 'Bioma movido para rascunho.', 'success');
        } catch (err) {
            const error = err as { message?: string };
            showToast(error.message || 'Erro ao alterar status de publicação.', 'error');
        } finally {
            setTogglingId(null);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setDeleteLoading(true);
        try {
            await vizinhancaRepo.deleteBioma(deleteTarget.id, deleteTarget.imagem_capa);
            showToast('Bioma excluído com sucesso.', 'success');
            setDeleteTarget(null);
            await fetchBiomas();
        } catch (err) {
            const error = err as { message?: string };
            showToast(error.message || 'Erro ao excluir bioma. Operação cancelada.', 'error');
        } finally {
            setDeleteLoading(false);
        }
    };

    // -------------------------------------------------------------------------
    // Species management inside modal
    // -------------------------------------------------------------------------

    const handleSelectCatalogSpecies = (species: CatalogSpeciesItem) => {
        const existing = linkedSpecies.find((item) => item.especie_id === species.id);
        if (existing) {
            handleStartEditLinkedSpecies(existing);
            return;
        }
        setSelectedSpeciesForForm(species);
        setEditingSpeciesDraftId(null);
        setSpeciesForm({
            porte: 'medio',
            tipo_raiz: '',
            adequada_calcada: true,
            adequada_sob_fiacao: false,
            distancia_minima_poste: '',
            recomendacao_plantio: '',
            ordem: (linkedSpecies.length + 1) * 10,
        });
    };

    const handleStartEditLinkedSpecies = (item: SpeciesLinkDraft) => {
        setSelectedSpeciesForForm(item.especie);
        setEditingSpeciesDraftId(item.especie_id);
        setSpeciesForm({
            porte: item.porte,
            tipo_raiz: item.tipo_raiz,
            adequada_calcada: item.adequada_calcada,
            adequada_sob_fiacao: item.adequada_sob_fiacao,
            distancia_minima_poste: item.distancia_minima_poste,
            recomendacao_plantio: item.recomendacao_plantio,
            ordem: item.ordem,
        });
    };

    const handleSaveSpeciesLink = async () => {
        const targetSpeciesId = editingSpeciesDraftId || selectedSpeciesForForm?.id;
        if (!targetSpeciesId) return;

        const existingDraft = linkedSpecies.find((s) => s.especie_id === targetSpeciesId);

        if (editingBiomaId) {
            setSavingSpeciesLink(true);
            try {
                await vizinhancaRepo.upsertBiomaEspecie({
                    id: existingDraft?.id,
                    bioma_id: editingBiomaId,
                    especie_id: targetSpeciesId,
                    porte: speciesForm.porte || null,
                    tipo_raiz: speciesForm.tipo_raiz.trim() || null,
                    adequada_calcada: speciesForm.adequada_calcada,
                    adequada_sob_fiacao: speciesForm.adequada_sob_fiacao,
                    distancia_minima_poste: speciesForm.distancia_minima_poste.trim() || null,
                    recomendacao_plantio: speciesForm.recomendacao_plantio.trim() || null,
                    ordem: Number.isFinite(speciesForm.ordem) ? speciesForm.ordem : 0,
                });
                const refreshed = await vizinhancaRepo.listBiomaEspecies(editingBiomaId);
                setLinkedSpecies(refreshed.map(mapDetailSpeciesToDraft));
                setBiomas((prev) =>
                    prev.map((b) =>
                        b.id === editingBiomaId ? { ...b, species_count: refreshed.length } : b
                    )
                );
                showToast('Espécie vinculada ao bioma.', 'success');
                resetSpeciesSubform();
            } catch (err) {
                const error = err as { message?: string };
                showToast(error.message || 'Erro ao salvar espécie do bioma.', 'error');
            } finally {
                setSavingSpeciesLink(false);
            }
            return;
        }

        // Local draft when creating a new biome
        const draftItem: SpeciesLinkDraft = {
            especie_id: targetSpeciesId,
            especie: selectedSpeciesForForm ?? existingDraft?.especie ?? null,
            porte: speciesForm.porte,
            tipo_raiz: speciesForm.tipo_raiz,
            adequada_calcada: speciesForm.adequada_calcada,
            adequada_sob_fiacao: speciesForm.adequada_sob_fiacao,
            distancia_minima_poste: speciesForm.distancia_minima_poste,
            recomendacao_plantio: speciesForm.recomendacao_plantio,
            ordem: Number.isFinite(speciesForm.ordem) ? speciesForm.ordem : 0,
        };

        setLinkedSpecies((prev) => {
            const exists = prev.some((item) => item.especie_id === targetSpeciesId);
            const updated = exists
                ? prev.map((item) => (item.especie_id === targetSpeciesId ? draftItem : item))
                : [...prev, draftItem];
            return [...updated].sort((a, b) => a.ordem - b.ordem);
        });
        showToast('Espécie adicionada à lista do bioma.', 'success');
        resetSpeciesSubform();
    };

    const handleRemoveSpeciesLink = async (item: SpeciesLinkDraft) => {
        if (editingBiomaId && item.id) {
            setDeletingSpeciesKey(item.especie_id);
            try {
                await vizinhancaRepo.deleteBiomaEspecie(item.id);
                const next = linkedSpecies.filter((s) => s.especie_id !== item.especie_id);
                setLinkedSpecies(next);
                setBiomas((prev) =>
                    prev.map((b) =>
                        b.id === editingBiomaId ? { ...b, species_count: next.length } : b
                    )
                );
                if (editingSpeciesDraftId === item.especie_id) {
                    resetSpeciesSubform();
                }
                showToast('Espécie removida do bioma.', 'success');
            } catch (err) {
                const error = err as { message?: string };
                showToast(error.message || 'Erro ao remover espécie do bioma.', 'error');
            } finally {
                setDeletingSpeciesKey(null);
            }
            return;
        }

        setLinkedSpecies((prev) => prev.filter((s) => s.especie_id !== item.especie_id));
        if (editingSpeciesDraftId === item.especie_id) {
            resetSpeciesSubform();
        }
    };

    const currentCoverPreview = coverPreviewUrl || formData.imagem_capa;

    return (
        <div className="space-y-6 animate-fade-in-up">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <button
                        type="button"
                        onClick={() => navigate('/conteudo')}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors mb-2 cursor-pointer"
                    >
                        <ArrowLeft size={16} />
                        Voltar para Conteúdo
                    </button>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <TreePine className="text-forest-600" size={24} />
                        Vizinhança Verde: Biomas
                    </h1>
                    <p className="text-gray-500">
                        Gerencie guias de plantio, cuidados, base legal, bibliografia e espécies nativas recomendadas por bioma.
                    </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={openNewModal}
                        className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
                    >
                        <Plus size={18} />
                        Novo Bioma
                    </button>
                </div>
            </div>

            {/* Listing */}
            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3].map((idx) => (
                        <div
                            key={idx}
                            className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden animate-pulse"
                        >
                            <div className="h-44 bg-gray-200" />
                            <div className="p-5 space-y-3">
                                <div className="h-5 w-2/3 bg-gray-200 rounded" />
                                <div className="h-4 w-full bg-gray-100 rounded" />
                                <div className="h-4 w-1/2 bg-gray-100 rounded" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : biomas.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center space-y-4">
                    <div className="w-16 h-16 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mx-auto">
                        <TreePine size={32} />
                    </div>
                    <div className="max-w-md mx-auto">
                        <h2 className="text-lg font-bold text-gray-900">Nenhum bioma cadastrado</h2>
                        <p className="text-sm text-gray-500 mt-1">
                            Crie o primeiro bioma para disponibilizar guias de arborização e espécies nativas no módulo Vizinhança Verde.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={openNewModal}
                        className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
                    >
                        <Plus size={18} />
                        Cadastrar Bioma
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {biomas.map((bioma) => (
                        <div
                            key={bioma.id}
                            className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-shadow flex flex-col"
                        >
                            {/* Cover */}
                            <div className="relative h-44 bg-gray-50 border-b border-gray-100 flex items-center justify-center overflow-hidden">
                                {bioma.imagem_capa ? (
                                    <img
                                        src={bioma.imagem_capa}
                                        alt={bioma.nome}
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <div className="flex flex-col items-center gap-2 text-gray-400">
                                        <TreePine size={36} />
                                        <span className="text-xs font-medium">Sem imagem de capa</span>
                                    </div>
                                )}

                                <div className="absolute top-3 left-3 flex items-center gap-2">
                                    <span
                                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                            bioma.publicado
                                                ? 'bg-emerald-100 text-emerald-800'
                                                : 'bg-amber-100 text-amber-800'
                                        }`}
                                    >
                                        {bioma.publicado ? 'Publicado' : 'Rascunho'}
                                    </span>
                                </div>

                                <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md text-xs font-mono bg-white/90 text-gray-700 border border-gray-200">
                                    Ordem {bioma.ordem}
                                </span>
                            </div>

                            {/* Body */}
                            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                <div className="space-y-2">
                                    <div>
                                        <h2 className="text-lg font-bold text-gray-900">{bioma.nome}</h2>
                                        <p className="text-xs font-mono text-gray-400">/{bioma.slug}</p>
                                    </div>
                                    <p className="text-sm text-gray-600 line-clamp-3">
                                        {bioma.resumo || 'Sem resumo cadastrado.'}
                                    </p>
                                </div>

                                <div className="space-y-4">
                                    <div className="flex items-center justify-between text-xs text-gray-600 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
                                        <span className="flex items-center gap-1.5 font-medium">
                                            <Sprout size={15} className="text-forest-600" />
                                            Espécies vinculadas
                                        </span>
                                        <span className="font-bold text-gray-900">{bioma.species_count}</span>
                                    </div>

                                    <div className="flex items-center gap-2 pt-1">
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(bioma)}
                                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-forest-600 text-white rounded-lg hover:bg-forest-700 transition-colors text-xs font-medium cursor-pointer"
                                        >
                                            <Pencil size={14} />
                                            Editar
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => handleTogglePublicado(bioma)}
                                            disabled={togglingId === bioma.id}
                                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-xs font-medium cursor-pointer disabled:opacity-50"
                                            title={bioma.publicado ? 'Despublicar' : 'Publicar'}
                                        >
                                            {togglingId === bioma.id ? (
                                                <Loader2 size={14} className="animate-spin" />
                                            ) : bioma.publicado ? (
                                                <EyeOff size={14} />
                                            ) : (
                                                <Eye size={14} />
                                            )}
                                            <span>{bioma.publicado ? 'Ocultar' : 'Publicar'}</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setDeleteTarget(bioma)}
                                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                            title="Excluir bioma"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Editor Modal */}
            {isEditorOpen && createPortal(
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
                        {/* Modal Header */}
                        <div className="flex items-center justify-between p-6 border-b border-gray-100">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-forest-50 text-forest-600">
                                    <TreePine size={20} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold text-gray-900">
                                        {editingBiomaId ? `Editar Bioma: ${formData.nome || ''}` : 'Novo Bioma'}
                                    </h2>
                                    <p className="text-xs text-gray-500">
                                        Preencha os conteúdos técnicos e vincule as espécies recomendadas.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={closeEditor}
                                disabled={saving}
                                className="text-gray-400 hover:text-gray-600 transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        {/* Tabs */}
                        <div className="flex flex-wrap gap-3 px-6 py-3 border-b border-gray-200 bg-white">
                            {[
                                { id: 'geral' as EditorTab, label: 'Geral', icon: Info },
                                { id: 'plantio' as EditorTab, label: 'Como Plantar & Cuidados', icon: BookOpen },
                                { id: 'legislacao' as EditorTab, label: 'Base Legal & Bibliografia', icon: Scale },
                                { id: 'especies' as EditorTab, label: `Espécies Recomendadas (${linkedSpecies.length})`, icon: Sprout },
                            ].map((tab) => {
                                const Icon = tab.icon;
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                                            isActive
                                                ? 'bg-forest-100 text-forest-700'
                                                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                                        }`}
                                    >
                                        <Icon size={16} />
                                        <span>{tab.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 overflow-y-auto flex-1 space-y-6">
                            {loadingEditor ? (
                                <div className="py-16 flex flex-col items-center justify-center gap-3 text-gray-500">
                                    <Loader2 size={28} className="animate-spin text-forest-600" />
                                    <span className="text-sm">Carregando dados do bioma...</span>
                                </div>
                            ) : (
                                <>
                                    {/* ABA 1: GERAL */}
                                    {activeTab === 'geral' && (
                                        <div className="space-y-5">
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div>
                                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                                        Nome do Bioma <span className="text-red-500">*</span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={formData.nome}
                                                        onChange={(e) => handleNameChange(e.target.value)}
                                                        placeholder="Ex: Mata Atlântica"
                                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                    />
                                                </div>

                                                <div>
                                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                                        Slug (URL) <span className="text-red-500">*</span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={formData.slug}
                                                        onChange={(e) => handleSlugChange(e.target.value)}
                                                        placeholder="Ex: mata-atlantica"
                                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white font-mono text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                                    Resumo
                                                </label>
                                                <textarea
                                                    rows={3}
                                                    value={formData.resumo}
                                                    onChange={(e) => setFormData((prev) => ({ ...prev, resumo: e.target.value }))}
                                                    placeholder="Breve descrição do bioma e foco de arborização urbana..."
                                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                />
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                                                <div>
                                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                                        Ordem de Exibição
                                                    </label>
                                                    <input
                                                        type="number"
                                                        value={formData.ordem}
                                                        onChange={(e) =>
                                                            setFormData((prev) => ({
                                                                ...prev,
                                                                ordem: parseInt(e.target.value, 10) || 0,
                                                            }))
                                                        }
                                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                    />
                                                </div>

                                                <div className="pt-2 md:pt-6">
                                                    <label className="inline-flex items-start gap-3 cursor-pointer select-none">
                                                        <input
                                                            type="checkbox"
                                                            checked={formData.publicado}
                                                            onChange={(e) =>
                                                                setFormData((prev) => ({
                                                                    ...prev,
                                                                    publicado: e.target.checked,
                                                                }))
                                                            }
                                                            className="w-5 h-5 mt-0.5 rounded border-gray-300 text-forest-600 focus:ring-forest-500"
                                                        />
                                                        <div>
                                                            <span className="text-sm font-semibold text-gray-900 block">
                                                                Publicar no portal (Vizinhança Verde)
                                                            </span>
                                                            <span className="text-xs text-gray-500">
                                                                Quando marcado, este bioma aparece na aba pública Vizinhança Verde. Desmarcado fica como rascunho.
                                                            </span>
                                                        </div>
                                                    </label>
                                                </div>
                                            </div>

                                            {/* Imagem de Capa */}
                                            <div className="space-y-2">
                                                <label className="block text-sm font-medium text-gray-700">
                                                    Imagem de Capa
                                                </label>
                                                <div className="border-2 border-dashed border-gray-300 rounded-xl p-4 bg-gray-50/50">
                                                    {currentCoverPreview ? (
                                                        <div className="flex flex-col sm:flex-row items-center gap-4">
                                                            <img
                                                                src={currentCoverPreview}
                                                                alt="Prévia da capa"
                                                                className="w-full sm:w-48 h-32 object-cover rounded-lg border border-gray-200"
                                                            />
                                                            <div className="flex flex-wrap gap-2">
                                                                <label className="inline-flex items-center gap-2 px-3.5 py-2 bg-forest-600 text-white rounded-lg hover:bg-forest-700 transition-colors text-sm font-medium cursor-pointer">
                                                                    <Upload size={16} />
                                                                    Trocar Imagem
                                                                    <input
                                                                        type="file"
                                                                        accept="image/*"
                                                                        className="hidden"
                                                                        onChange={handleCoverSelect}
                                                                    />
                                                                </label>
                                                                <button
                                                                    type="button"
                                                                    onClick={handleRemoveCover}
                                                                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-50 transition-colors text-sm font-medium cursor-pointer"
                                                                >
                                                                    <Trash2 size={16} />
                                                                    Remover Capa
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <label className="flex flex-col items-center justify-center py-6 cursor-pointer text-center">
                                                            <div className="w-12 h-12 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mb-2">
                                                                <ImageIcon size={22} />
                                                            </div>
                                                            <span className="text-sm font-medium text-gray-700">
                                                                Clique para selecionar a imagem de capa
                                                            </span>
                                                            <span className="text-xs text-gray-500 mt-1">
                                                                PNG, JPG ou WebP
                                                            </span>
                                                            <input
                                                                type="file"
                                                                accept="image/*"
                                                                className="hidden"
                                                                onChange={handleCoverSelect}
                                                            />
                                                        </label>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* ABA 2: COMO PLANTAR & CUIDADOS */}
                                    {activeTab === 'plantio' && (
                                        <div className="space-y-6">
                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                                    Como Plantar
                                                </label>
                                                <RichTextEditor
                                                    key={`${editingBiomaId ?? 'new'}-como-plantar`}
                                                    content={formData.como_plantar}
                                                    onChange={(html) =>
                                                        setFormData((prev) => ({ ...prev, como_plantar: html }))
                                                    }
                                                    placeholder="Descreva o passo a passo de abertura de cova, tutoramento e plantio..."
                                                    orgao="vizinhanca-verde/biomas"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                                    Cuidados Após o Plantio
                                                </label>
                                                <RichTextEditor
                                                    key={`${editingBiomaId ?? 'new'}-cuidados-plantio`}
                                                    content={formData.cuidados_plantio}
                                                    onChange={(html) =>
                                                        setFormData((prev) => ({ ...prev, cuidados_plantio: html }))
                                                    }
                                                    placeholder="Oriente sobre rega, poda de condução, adubação e proteção da muda..."
                                                    orgao="vizinhanca-verde/biomas"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* ABA 3: BASE LEGAL & BIBLIOGRAFIA */}
                                    {activeTab === 'legislacao' && (
                                        <div className="space-y-6">
                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                                    Dispositivos Legais e Orientações
                                                </label>
                                                <RichTextEditor
                                                    key={`${editingBiomaId ?? 'new'}-legislacao`}
                                                    content={formData.legislacao_orientacoes}
                                                    onChange={(html) =>
                                                        setFormData((prev) => ({
                                                            ...prev,
                                                            legislacao_orientacoes: html,
                                                        }))
                                                    }
                                                    placeholder="Informe leis municipais/estaduais, artigos, cláusulas e normas de arborização urbana..."
                                                    orgao="vizinhanca-verde/biomas"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                                    Bibliografia e Estudos na Íntegra
                                                </label>
                                                <RichTextEditor
                                                    key={`${editingBiomaId ?? 'new'}-bibliografia`}
                                                    content={formData.bibliografia}
                                                    onChange={(html) =>
                                                        setFormData((prev) => ({ ...prev, bibliografia: html }))
                                                    }
                                                    placeholder="Cite artigos científicos, manuais técnicos e links de referência..."
                                                    orgao="vizinhanca-verde/biomas"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* ABA 4: ESPECIES RECOMENDADAS */}
                                    {activeTab === 'especies' && (
                                        <div className="space-y-6">
                                            {catalogTotalCount !== null && catalogTotalCount < 10 && (
                                                <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                                                    <AlertCircle size={18} className="shrink-0 mt-0.5" />
                                                    <div>
                                                        <p className="font-semibold">
                                                            Catálogo com poucas espécies cadastradas ({catalogTotalCount})
                                                        </p>
                                                        <p className="text-xs mt-0.5">
                                                            Somente espécies já cadastradas na tabela de espécies podem ser vinculadas ao bioma. Caso falte alguma espécie nativa, cadastre-a primeiro na seção Espécies.
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Search + Picker */}
                                            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-4">
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                    <h3 className="text-sm font-bold text-gray-900">
                                                        Buscar Espécie do Catálogo
                                                    </h3>
                                                    <span className="text-xs text-gray-500">
                                                        Clique em uma espécie para configurar ou editar no bioma
                                                    </span>
                                                </div>

                                                <div className="relative">
                                                    <Search
                                                        size={16}
                                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                                                    />
                                                    <input
                                                        type="text"
                                                        value={speciesSearch}
                                                        onChange={(e) => setSpeciesSearch(e.target.value)}
                                                        placeholder="Buscar por nome científico ou popular..."
                                                        className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                    />
                                                </div>

                                                {searchingSpecies ? (
                                                    <div className="py-4 flex items-center justify-center gap-2 text-xs text-gray-500">
                                                        <Loader2 size={16} className="animate-spin text-forest-600" />
                                                        Buscando espécies...
                                                    </div>
                                                ) : catalogResults.length === 0 ? (
                                                    <p className="text-xs text-gray-500 text-center py-3">
                                                        Nenhuma espécie encontrada para este termo.
                                                    </p>
                                                ) : (
                                                    <div className="max-h-44 overflow-y-auto divide-y divide-gray-100 bg-white border border-gray-200 rounded-lg">
                                                        {catalogResults.map((sp) => {
                                                            const isLinked = linkedSpecies.some(
                                                                (item) => item.especie_id === sp.id
                                                            );
                                                            return (
                                                                <button
                                                                    key={sp.id}
                                                                    type="button"
                                                                    onClick={() => handleSelectCatalogSpecies(sp)}
                                                                    className="w-full text-left px-3 py-2.5 hover:bg-gray-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                                                                >
                                                                    <div>
                                                                        <span className="text-sm font-medium italic text-gray-900">
                                                                            {sp.nome_cientifico}
                                                                        </span>
                                                                        {sp.nome_popular && (
                                                                            <span className="text-xs text-gray-500 ml-2">
                                                                                ({sp.nome_popular})
                                                                            </span>
                                                                        )}
                                                                        {sp.familia?.familia_nome && (
                                                                            <span className="block text-xs text-gray-600">
                                                                                {sp.familia.familia_nome}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <span
                                                                        className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                                                                            isLinked
                                                                                ? 'bg-forest-100 text-forest-700'
                                                                                : 'bg-gray-100 text-gray-700'
                                                                        }`}
                                                                    >
                                                                        {isLinked ? 'Editar vínculo' : 'Selecionar'}
                                                                    </span>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                )}

                                                {/* Species Attributes Subform */}
                                                {(selectedSpeciesForForm || editingSpeciesDraftId) && (
                                                    <div className="bg-white border border-forest-300 rounded-xl p-4 space-y-4">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <div>
                                                                <span className="text-xs font-semibold uppercase tracking-wider text-forest-600">
                                                                    {editingSpeciesDraftId ? 'Editando espécie vinculada' : 'Nova espécie no bioma'}
                                                                </span>
                                                                <h4 className="text-base font-bold italic text-gray-900">
                                                                    {selectedSpeciesForForm?.nome_cientifico || 'Espécie selecionada'}
                                                                </h4>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={resetSpeciesSubform}
                                                                className="text-xs text-gray-500 hover:text-gray-900 cursor-pointer"
                                                            >
                                                                Cancelar seleção
                                                            </button>
                                                        </div>

                                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                            <div>
                                                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                                                    Porte
                                                                </label>
                                                                <select
                                                                    value={speciesForm.porte}
                                                                    onChange={(e) =>
                                                                        setSpeciesForm((prev) => ({
                                                                            ...prev,
                                                                            porte: e.target.value as PorteOption,
                                                                        }))
                                                                    }
                                                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                                >
                                                                    <option value="">Não informado</option>
                                                                    <option value="pequeno">Pequeno</option>
                                                                    <option value="medio">Médio</option>
                                                                    <option value="grande">Grande</option>
                                                                </select>
                                                            </div>

                                                            <div>
                                                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                                                    Tipo de Raiz
                                                                </label>
                                                                <input
                                                                    type="text"
                                                                    value={speciesForm.tipo_raiz}
                                                                    onChange={(e) =>
                                                                        setSpeciesForm((prev) => ({
                                                                            ...prev,
                                                                            tipo_raiz: e.target.value,
                                                                        }))
                                                                    }
                                                                    placeholder="Ex: Pivotante profunda"
                                                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                                />
                                                            </div>

                                                            <div>
                                                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                                                    Distância Mínima de Poste
                                                                </label>
                                                                <input
                                                                    type="text"
                                                                    value={speciesForm.distancia_minima_poste}
                                                                    onChange={(e) =>
                                                                        setSpeciesForm((prev) => ({
                                                                            ...prev,
                                                                            distancia_minima_poste: e.target.value,
                                                                        }))
                                                                    }
                                                                    placeholder="Ex: 5 metros"
                                                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                                                            <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={speciesForm.adequada_calcada}
                                                                    onChange={(e) =>
                                                                        setSpeciesForm((prev) => ({
                                                                            ...prev,
                                                                            adequada_calcada: e.target.checked,
                                                                        }))
                                                                    }
                                                                    className="w-4 h-4 rounded border-gray-300 text-forest-600 focus:ring-forest-500"
                                                                />
                                                                Adequada para calçada
                                                            </label>

                                                            <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={speciesForm.adequada_sob_fiacao}
                                                                    onChange={(e) =>
                                                                        setSpeciesForm((prev) => ({
                                                                            ...prev,
                                                                            adequada_sob_fiacao: e.target.checked,
                                                                        }))
                                                                    }
                                                                    className="w-4 h-4 rounded border-gray-300 text-forest-600 focus:ring-forest-500"
                                                                />
                                                                Adequada sob fiação
                                                            </label>

                                                            <div>
                                                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                                                    Ordem
                                                                </label>
                                                                <input
                                                                    type="number"
                                                                    value={speciesForm.ordem}
                                                                    onChange={(e) =>
                                                                        setSpeciesForm((prev) => ({
                                                                            ...prev,
                                                                            ordem: parseInt(e.target.value, 10) || 0,
                                                                        }))
                                                                    }
                                                                    className="w-full px-3 py-1.5 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div>
                                                            <label className="block text-xs font-medium text-gray-700 mb-1">
                                                                Recomendação Técnica de Plantio
                                                            </label>
                                                            <textarea
                                                                rows={2}
                                                                value={speciesForm.recomendacao_plantio}
                                                                onChange={(e) =>
                                                                    setSpeciesForm((prev) => ({
                                                                        ...prev,
                                                                        recomendacao_plantio: e.target.value,
                                                                    }))
                                                                }
                                                                placeholder="Observações sobre canteiro, recuo predial, sombra..."
                                                                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 focus:ring-2 focus:ring-forest-500 outline-none"
                                                            />
                                                        </div>

                                                        <div className="flex justify-end">
                                                            <button
                                                                type="button"
                                                                onClick={handleSaveSpeciesLink}
                                                                disabled={savingSpeciesLink}
                                                                className="inline-flex items-center gap-2 px-4 py-2 bg-forest-600 text-white rounded-lg hover:bg-forest-700 transition-colors text-sm font-medium cursor-pointer disabled:opacity-50"
                                                            >
                                                                {savingSpeciesLink ? (
                                                                    <Loader2 size={15} className="animate-spin" />
                                                                ) : (
                                                                    <Check size={15} />
                                                                )}
                                                                <span>
                                                                    {editingSpeciesDraftId ? 'Atualizar Espécie' : 'Vincular Espécie'}
                                                                </span>
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Linked species list */}
                                            <div className="space-y-3">
                                                <h3 className="text-sm font-bold text-gray-900">
                                                    Espécies Vinculadas ({linkedSpecies.length})
                                                </h3>

                                                {linkedSpecies.length === 0 ? (
                                                    <div className="text-center py-8 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-500">
                                                        Nenhuma espécie vinculada a este bioma ainda.
                                                    </div>
                                                ) : (
                                                    <div className="space-y-2.5">
                                                        {linkedSpecies.map((item) => (
                                                            <div
                                                                key={item.especie_id}
                                                                className="bg-gray-50 border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                                            >
                                                                <div className="space-y-1">
                                                                    <div className="flex flex-wrap items-center gap-2">
                                                                        <span className="font-bold italic text-gray-900">
                                                                            {item.especie?.nome_cientifico || item.especie_id}
                                                                        </span>
                                                                        {item.especie?.nome_popular && (
                                                                            <span className="text-xs text-gray-500">
                                                                                ({item.especie.nome_popular})
                                                                            </span>
                                                                        )}
                                                                        {item.porte && (
                                                                            <span className="text-xs px-2 py-0.5 rounded-full bg-forest-100 text-forest-700 font-medium">
                                                                                {PORTE_LABELS[item.porte] || item.porte}
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    <div className="flex flex-wrap gap-2 text-xs text-gray-600">
                                                                        <span>
                                                                            Calçada: {item.adequada_calcada ? 'Sim' : 'Não'}
                                                                        </span>
                                                                        <span>|</span>
                                                                        <span>
                                                                            Sob fiação: {item.adequada_sob_fiacao ? 'Sim' : 'Não'}
                                                                        </span>
                                                                        {item.tipo_raiz && (
                                                                            <>
                                                                                <span>|</span>
                                                                                <span>Raiz: {item.tipo_raiz}</span>
                                                                            </>
                                                                        )}
                                                                        {item.distancia_minima_poste && (
                                                                            <>
                                                                                <span>|</span>
                                                                                <span>Poste: {item.distancia_minima_poste}</span>
                                                                            </>
                                                                        )}
                                                                    </div>

                                                                    {item.recomendacao_plantio && (
                                                                        <p className="text-xs text-gray-600">
                                                                            {item.recomendacao_plantio}
                                                                        </p>
                                                                    )}
                                                                </div>

                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleStartEditLinkedSpecies(item)}
                                                                        className="p-1.5 text-gray-400 hover:text-forest-600 hover:bg-forest-50 rounded-lg transition-colors cursor-pointer"
                                                                        title="Editar recomendações da espécie"
                                                                    >
                                                                        <Pencil size={16} />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleRemoveSpeciesLink(item)}
                                                                        disabled={deletingSpeciesKey === item.especie_id}
                                                                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                                                        title="Remover espécie do bioma"
                                                                    >
                                                                        {deletingSpeciesKey === item.especie_id ? (
                                                                            <Loader2 size={16} className="animate-spin" />
                                                                        ) : (
                                                                            <Trash2 size={16} />
                                                                        )}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex items-center justify-end gap-3">
                            <button
                                type="button"
                                onClick={closeEditor}
                                disabled={saving}
                                className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveBioma}
                                disabled={saving || loadingEditor}
                                className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                                {saving ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin" />
                                        Salvando...
                                    </>
                                ) : (
                                    <>
                                        <Save size={16} />
                                        Salvar Bioma
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <ConfirmDeleteModal
                isOpen={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleConfirmDelete}
                title="Excluir Bioma?"
                itemName={deleteTarget?.nome || ''}
                description="Esta ação removerá a imagem de capa, o conteúdo técnico e os vínculos de espécies deste bioma."
                loading={deleteLoading}
            />
        </div>
    );
}
