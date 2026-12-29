import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Navigate, useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    Calendar,
    CheckCircle2,
    Clock,
    Loader2,
    MapPin,
    MessageSquareText,
    RefreshCw,
    Search,
    ShieldCheck,
    UserCheck,
    X,
    XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/authContext';
import { useToast } from '../../hooks/useToast';
import {
    vizinhancaRepo,
    type SolicitacaoColaboradorDetail,
} from '../../services/vizinhancaRepo';

type StatusFilter = 'pendente' | 'aprovada' | 'recusada' | 'todas';

const STATUS_TABS: Array<{ key: StatusFilter; label: string }> = [
    { key: 'pendente', label: 'Pendentes' },
    { key: 'aprovada', label: 'Aprovadas' },
    { key: 'recusada', label: 'Recusadas' },
    { key: 'todas', label: 'Todas' },
];

function formatDateTimeBR(isoString: string | null | undefined): string {
    if (!isoString) return 'Não informado';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    return d.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function getStatusBadge(status: string): { label: string; className: string } {
    switch (status) {
        case 'aprovada':
            return {
                label: 'Aprovada',
                className: 'bg-emerald-100 text-emerald-800',
            };
        case 'recusada':
            return {
                label: 'Recusada',
                className: 'bg-red-100 text-red-800',
            };
        default:
            return {
                label: 'Pendente',
                className: 'bg-amber-100 text-amber-800',
            };
    }
}

export default function VizinhancaSolicitacoes() {
    const navigate = useNavigate();
    const { profile } = useAuth();
    const { showToast } = useToast();

    const isGlobalAdmin =
        profile?.role === 'Curador Mestre' || profile?.role === 'Coordenador Científico';

    const [solicitacoes, setSolicitacoes] = useState<SolicitacaoColaboradorDetail[]>([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('pendente');
    const [searchTerm, setSearchTerm] = useState('');

    // Modais de aprovação / recusa
    const [approveTarget, setApproveTarget] = useState<SolicitacaoColaboradorDetail | null>(null);
    const [rejectTarget, setRejectTarget] = useState<SolicitacaoColaboradorDetail | null>(null);
    const [motivoRecusa, setMotivoRecusa] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const loadSolicitacoes = useCallback(async () => {
        setLoading(true);
        try {
            const data = await vizinhancaRepo.listSolicitacoes();
            setSolicitacoes(data);
        } catch (err) {
            console.error('Erro ao carregar solicitações de colaborador:', err);
            showToast('Erro ao carregar solicitações de colaborador.', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        if (isGlobalAdmin) {
            void loadSolicitacoes();
        }
    }, [isGlobalAdmin, loadSolicitacoes]);

    const counts = useMemo(() => {
        const result = { pendente: 0, aprovada: 0, recusada: 0, todas: solicitacoes.length };
        for (const item of solicitacoes) {
            if (item.status === 'pendente') result.pendente += 1;
            else if (item.status === 'aprovada') result.aprovada += 1;
            else if (item.status === 'recusada') result.recusada += 1;
        }
        return result;
    }, [solicitacoes]);

    const filteredSolicitacoes = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        return solicitacoes.filter((item) => {
            if (statusFilter !== 'todas' && item.status !== statusFilter) {
                return false;
            }
            if (!term) return true;

            const haystack = [
                item.user_name ?? '',
                item.estados?.nome ?? '',
                item.estados?.uf ?? '',
                item.municipios?.nome ?? '',
                item.bairro ?? '',
                item.motivacao ?? '',
            ]
                .join(' ')
                .toLowerCase();

            return haystack.includes(term);
        });
    }, [solicitacoes, statusFilter, searchTerm]);

    const handleConfirmApprove = async () => {
        if (!approveTarget) return;
        setSubmitting(true);
        try {
            await vizinhancaRepo.analisarSolicitacao({
                solicitacaoId: approveTarget.id,
                aprovar: true,
            });
            showToast(
                `Solicitação de ${approveTarget.user_name || 'colaborador'} aprovada com sucesso.`,
                'success'
            );
            setApproveTarget(null);
            await loadSolicitacoes();
        } catch (err) {
            console.error('Erro ao aprovar solicitação:', err);
            const message = err instanceof Error ? err.message : 'Erro ao aprovar solicitação.';
            showToast(message, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleConfirmReject = async () => {
        if (!rejectTarget) return;
        setSubmitting(true);
        try {
            await vizinhancaRepo.analisarSolicitacao({
                solicitacaoId: rejectTarget.id,
                aprovar: false,
                motivoRecusa: motivoRecusa.trim() || undefined,
            });
            showToast('Solicitação recusada com sucesso.', 'success');
            setRejectTarget(null);
            setMotivoRecusa('');
            await loadSolicitacoes();
        } catch (err) {
            console.error('Erro ao recusar solicitação:', err);
            const message = err instanceof Error ? err.message : 'Erro ao recusar solicitação.';
            showToast(message, 'error');
        } finally {
            setSubmitting(false);
        }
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
                        <UserCheck className="text-forest-600" size={24} />
                        Solicitações de Colaborador de Plantio
                    </h1>
                    <p className="text-gray-500">
                        Analise os pedidos de consulentes interessados em registrar árvores no projeto Vizinhança Verde.
                    </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={() => void loadSolicitacoes()}
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                        Atualizar
                    </button>

                    <button
                        type="button"
                        onClick={() => navigate('/vizinhanca-verde/painel')}
                        className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
                    >
                        <ArrowLeft size={16} />
                        Painel Vizinhança Verde
                    </button>
                </div>
            </div>

            {/* Abas de status */}
            <div className="flex flex-wrap gap-3 border-b border-gray-200 pb-2">
                {STATUS_TABS.map((tab) => {
                    const isActive = statusFilter === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setStatusFilter(tab.key)}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                                isActive
                                    ? 'bg-forest-100 text-forest-700'
                                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                            }`}
                        >
                            <span>{tab.label}</span>
                            <span
                                className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                    isActive
                                        ? 'bg-white text-forest-700'
                                        : 'bg-gray-100 text-gray-600'
                                }`}
                            >
                                {counts[tab.key]}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Busca */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <span className="text-sm text-gray-500">
                    Exibindo <strong className="text-gray-900">{filteredSolicitacoes.length}</strong>{' '}
                    {filteredSolicitacoes.length === 1 ? 'solicitação' : 'solicitações'}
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
                        placeholder="Buscar por nome, município ou bairro..."
                        className="w-full pl-9 pr-9 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none"
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            onClick={() => setSearchTerm('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-0.5 cursor-pointer"
                            aria-label="Limpar busca"
                        >
                            <X size={15} />
                        </button>
                    )}
                </div>
            </div>

            {/* Lista de solicitações */}
            {loading ? (
                <div className="grid grid-cols-1 gap-4">
                    {[1, 2, 3].map((idx) => (
                        <div
                            key={idx}
                            className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 animate-pulse space-y-4"
                        >
                            <div className="flex items-center justify-between">
                                <div className="h-5 w-48 bg-gray-200 rounded" />
                                <div className="h-6 w-24 bg-gray-100 rounded-full" />
                            </div>
                            <div className="h-4 w-72 bg-gray-100 rounded" />
                            <div className="h-20 w-full bg-gray-50 rounded-lg" />
                        </div>
                    ))}
                </div>
            ) : filteredSolicitacoes.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center space-y-3">
                    <div className="w-14 h-14 rounded-full bg-forest-50 text-forest-600 flex items-center justify-center mx-auto">
                        <UserCheck size={28} />
                    </div>
                    <h2 className="text-lg font-bold text-gray-900">
                        Nenhuma solicitação encontrada
                    </h2>
                    <p className="text-sm text-gray-500 max-w-md mx-auto">
                        Não há solicitações para os filtros atuais. Ajuste o status ou o termo de busca.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4">
                    {filteredSolicitacoes.map((item) => {
                        const badge = getStatusBadge(item.status);
                        return (
                            <article
                                key={item.id}
                                className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4"
                            >
                                {/* Topo do card */}
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                    <div className="space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <h2 className="text-lg font-bold text-gray-900">
                                                {item.user_name || 'Usuário sem nome cadastrado'}
                                            </h2>
                                            <span
                                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.className}`}
                                            >
                                                {badge.label}
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                                            <span className="inline-flex items-center gap-1.5">
                                                <MapPin size={14} className="text-forest-600" />
                                                <strong className="text-gray-900">
                                                    {item.bairro}
                                                </strong>
                                                {item.municipios?.nome ? `, ${item.municipios.nome}` : ''}
                                                {item.estados?.uf ? ` - ${item.estados.uf}` : ''}
                                                {item.estados?.nome ? ` (${item.estados.nome})` : ''}
                                            </span>

                                            <span className="inline-flex items-center gap-1.5">
                                                <Calendar size={14} className="text-forest-600" />
                                                Solicitado em {formatDateTimeBR(item.created_at)}
                                            </span>
                                        </div>
                                    </div>

                                    {item.status === 'pendente' && (
                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setRejectTarget(item);
                                                    setMotivoRecusa('');
                                                }}
                                                className="inline-flex items-center justify-center gap-1.5 bg-white text-red-600 border border-red-200 px-3.5 py-2 rounded-lg hover:bg-red-50 transition-colors text-xs font-medium whitespace-nowrap cursor-pointer"
                                            >
                                                <XCircle size={15} />
                                                Recusar
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => setApproveTarget(item)}
                                                className="inline-flex items-center justify-center gap-1.5 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm text-xs font-medium whitespace-nowrap cursor-pointer"
                                            >
                                                <CheckCircle2 size={15} />
                                                Aprovar
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Motivação */}
                                <div className="bg-gray-50 border border-gray-100 rounded-lg p-4 space-y-1.5">
                                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                                        <MessageSquareText size={14} className="text-forest-600" />
                                        <span>Por que quer fazer parte do projeto</span>
                                    </div>
                                    <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                                        {item.motivacao}
                                    </p>
                                </div>

                                {/* Dados de análise (se já analisada) */}
                                {item.status !== 'pendente' && (
                                    <div className="pt-3 border-t border-gray-100 flex flex-col gap-2 text-xs text-gray-500">
                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                            <span className="inline-flex items-center gap-1.5">
                                                <ShieldCheck size={14} className="text-forest-600" />
                                                Analisado por{' '}
                                                <strong className="text-gray-900">
                                                    {item.analisado_por_name || 'Administrador'}
                                                </strong>
                                            </span>
                                            {item.analisado_em && (
                                                <span className="inline-flex items-center gap-1.5">
                                                    <Clock size={14} className="text-forest-600" />
                                                    em {formatDateTimeBR(item.analisado_em)}
                                                </span>
                                            )}
                                        </div>

                                        {item.status === 'recusada' && item.motivo_recusa && (
                                            <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">
                                                <strong>Motivo da recusa:</strong> {item.motivo_recusa}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}

            {/* Modal de Confirmação de Aprovação */}
            {approveTarget &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
                        <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                            <div className="flex items-center justify-between p-6 border-b border-gray-100">
                                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                    <UserCheck className="text-forest-600" size={20} />
                                    Aprovar Colaborador de Plantio
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setApproveTarget(null)}
                                    disabled={submitting}
                                    className="text-gray-400 hover:text-gray-600 cursor-pointer disabled:opacity-50"
                                    aria-label="Fechar"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="p-6">
                                <p className="text-sm text-gray-600 leading-relaxed">
                                    Ao confirmar,{' '}
                                    <strong className="text-gray-900">
                                        {approveTarget.user_name || 'este usuário'}
                                    </strong>{' '}
                                    será promovido para o perfil{' '}
                                    <strong className="text-forest-700">Colaborador de Plantio</strong> e
                                    poderá acessar o painel para registrar árvores plantadas em{' '}
                                    {approveTarget.municipios?.nome || approveTarget.bairro}
                                    {approveTarget.estados?.uf ? ` - ${approveTarget.estados.uf}` : ''}.
                                </p>
                            </div>

                            <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => setApproveTarget(null)}
                                    disabled={submitting}
                                    className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void handleConfirmApprove()}
                                    disabled={submitting}
                                    className="inline-flex items-center justify-center gap-2 bg-forest-600 text-white px-4 py-2 rounded-lg hover:bg-forest-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                    {submitting ? (
                                        <>
                                            <Loader2 size={16} className="animate-spin" />
                                            Aprovando...
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 size={16} />
                                            Confirmar Aprovação
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

            {/* Modal de Recusa */}
            {rejectTarget &&
                createPortal(
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
                        <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                            <div className="flex items-center justify-between p-6 border-b border-gray-100">
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900">
                                        Recusar Solicitação
                                    </h3>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Solicitante:{' '}
                                        <strong className="text-gray-900">
                                            {rejectTarget.user_name || 'Usuário sem nome'}
                                        </strong>
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setRejectTarget(null)}
                                    disabled={submitting}
                                    className="text-gray-400 hover:text-gray-600 cursor-pointer disabled:opacity-50"
                                    aria-label="Fechar"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="p-6 space-y-2">
                                <label
                                    htmlFor="motivo-recusa-solicitacao"
                                    className="block text-sm font-medium text-gray-700"
                                >
                                    Motivo da recusa (opcional)
                                </label>
                                <textarea
                                    id="motivo-recusa-solicitacao"
                                    rows={4}
                                    value={motivoRecusa}
                                    onChange={(e) => setMotivoRecusa(e.target.value)}
                                    placeholder="Explique brevemente o motivo caso deseje dar retorno ao solicitante..."
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-forest-500 outline-none resize-none"
                                />
                            </div>

                            <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => setRejectTarget(null)}
                                    disabled={submitting}
                                    className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void handleConfirmReject()}
                                    disabled={submitting}
                                    className="inline-flex items-center justify-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                    {submitting ? (
                                        <>
                                            <Loader2 size={16} className="animate-spin" />
                                            Recusando...
                                        </>
                                    ) : (
                                        <>
                                            <XCircle size={16} />
                                            Confirmar Recusa
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
}
