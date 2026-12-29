import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FunctionsHttpError } from '@supabase/supabase-js';
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Calendar,
    CheckCircle2,
    Clock,
    Loader2,
    Lock,
    LogOut,
    Mail,
    MapPin,
    Send,
    Sprout,
    TreePine,
    User,
    UserCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/authContext';
import { supabase } from '../../lib/supabase';
import {
    vizinhancaRepo,
    type EstadoRow,
    type MunicipioRow,
    type SolicitacaoColaboradorDetail,
} from '../../services/vizinhancaRepo';

type AuthMode = 'login' | 'signup';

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

export default function ParticiparVizinhancaVerde() {
    const navigate = useNavigate();
    const { session, profile, loading: authLoading, signOut } = useAuth();

    const isLocalhost =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const publicPortalUrl = isLocalhost
        ? '/vizinhanca-verde'
        : 'https://veridiasaber.com.br/vizinhanca-verde';

    // Estados de autenticação
    const [authMode, setAuthMode] = useState<AuthMode>('login');
    const [loginEmail, setLoginEmail] = useState('');
    const [loginPassword, setLoginPassword] = useState('');
    const [signupName, setSignupName] = useState('');
    const [signupEmail, setSignupEmail] = useState('');
    const [signupPassword, setSignupPassword] = useState('');
    const [authSubmitting, setAuthSubmitting] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const [authSuccess, setAuthSuccess] = useState<string | null>(null);

    // Estados de solicitação (Consulente)
    const [solicitacoes, setSolicitacoes] = useState<SolicitacaoColaboradorDetail[]>([]);
    const [loadingSolicitacoes, setLoadingSolicitacoes] = useState(false);
    const [solicitacoesError, setSolicitacoesError] = useState<string | null>(null);

    const [estados, setEstados] = useState<EstadoRow[]>([]);
    const [municipios, setMunicipios] = useState<MunicipioRow[]>([]);
    const [loadingMunicipios, setLoadingMunicipios] = useState(false);

    const [estadoId, setEstadoId] = useState('');
    const [municipioId, setMunicipioId] = useState('');
    const [bairro, setBairro] = useState('');
    const [motivacao, setMotivacao] = useState('');
    const [formError, setFormError] = useState<string | null>(null);
    const [formSuccess, setFormSuccess] = useState<string | null>(null);
    const [submittingForm, setSubmittingForm] = useState(false);

    const userId = session?.user?.id;
    const isConsulente = profile?.role === 'Consulente';

    const loadConsulenteData = useCallback(async () => {
        if (!userId || !isConsulente) return;
        setLoadingSolicitacoes(true);
        setSolicitacoesError(null);
        try {
            const [mySolicitacoes, estadosList] = await Promise.all([
                vizinhancaRepo.getMySolicitacoes(userId),
                vizinhancaRepo.listEstados(),
            ]);
            setSolicitacoes(mySolicitacoes);
            setEstados(estadosList);
        } catch (err) {
            console.error('Erro ao carregar solicitações:', err);
            setSolicitacoesError(
                'Não foi possível carregar suas informações de solicitação. Tente novamente.'
            );
        } finally {
            setLoadingSolicitacoes(false);
        }
    }, [userId, isConsulente]);

    useEffect(() => {
        if (userId && isConsulente) {
            void loadConsulenteData();
        }
    }, [userId, isConsulente, loadConsulenteData]);

    useEffect(() => {
        if (!estadoId) return;
        let cancelled = false;
        const loadMunicipios = async () => {
            setLoadingMunicipios(true);
            try {
                const list = await vizinhancaRepo.listMunicipiosByEstado(Number(estadoId));
                if (!cancelled) {
                    setMunicipios(list);
                }
            } catch (err) {
                console.error('Erro ao carregar municípios:', err);
                if (!cancelled) {
                    setFormError('Erro ao carregar os municípios do estado selecionado.');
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
    }, [estadoId]);

    const pendingSolicitacao = useMemo(
        () => solicitacoes.find((s) => s.status === 'pendente') ?? null,
        [solicitacoes]
    );

    const lastRejectedSolicitacao = useMemo(
        () => solicitacoes.find((s) => s.status === 'recusada') ?? null,
        [solicitacoes]
    );

    const handleGoogleLogin = async () => {
        setGoogleLoading(true);
        setAuthError(null);
        setAuthSuccess(null);

        try {
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: `${window.location.origin}/participar-vizinhanca-verde`,
                    queryParams: {
                        access_type: 'offline',
                        prompt: 'consent',
                    },
                },
            });

            if (error) throw error;
        } catch (err) {
            const error = err as { message?: string };
            setAuthError(error.message || 'Erro ao conectar com Google.');
            setGoogleLoading(false);
        }
    };

    const handleEmailLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setAuthSubmitting(true);
        setAuthError(null);
        setAuthSuccess(null);

        try {
            const { data, error: functionError } = await supabase.functions.invoke('login-proxy', {
                body: { email: loginEmail.trim(), password: loginPassword },
            });

            if (functionError) {
                if (
                    functionError instanceof FunctionsHttpError &&
                    typeof functionError.context === 'object' &&
                    functionError.context !== null &&
                    'status' in functionError.context &&
                    functionError.context.status === 401
                ) {
                    throw new Error('Invalid login credentials');
                }
                throw functionError;
            }

            if (data?.error) {
                throw new Error(data.error);
            }

            if (data?.data?.session) {
                const { error: sessionError } = await supabase.auth.setSession(data.data.session);
                if (sessionError) throw sessionError;

                await new Promise<void>((resolve) => {
                    const {
                        data: { subscription },
                    } = supabase.auth.onAuthStateChange((event) => {
                        if (event === 'SIGNED_IN') {
                            subscription.unsubscribe();
                            resolve();
                        }
                    });
                    window.setTimeout(() => {
                        subscription.unsubscribe();
                        resolve();
                    }, 3000);
                });
            } else {
                throw new Error('Erro inesperado ao iniciar sessão.');
            }
        } catch (err) {
            const error = err as { message?: string };
            if (
                error.message === 'Invalid login credentials' ||
                error.message?.includes('Invalid login')
            ) {
                setAuthError('E-mail ou senha incorretos.');
            } else {
                console.error('Login error:', err);
                setAuthError('Ocorreu um erro ao entrar. Tente novamente.');
            }
        } finally {
            setAuthSubmitting(false);
        }
    };

    const handleSignUp = async (e: React.FormEvent) => {
        e.preventDefault();
        setAuthError(null);
        setAuthSuccess(null);

        const trimmedName = signupName.trim();
        const trimmedEmail = signupEmail.trim();

        if (trimmedName.length < 3) {
            setAuthError('Informe seu nome completo (mínimo 3 caracteres).');
            return;
        }
        if (signupPassword.length < 6) {
            setAuthError('A senha deve ter pelo menos 6 caracteres.');
            return;
        }

        setAuthSubmitting(true);
        try {
            const { data, error } = await supabase.auth.signUp({
                email: trimmedEmail,
                password: signupPassword,
                options: {
                    data: { full_name: trimmedName },
                    emailRedirectTo: `${window.location.origin}/participar-vizinhanca-verde`,
                },
            });

            if (error) throw error;

            if (!data.session) {
                setAuthSuccess(
                    `Conta criada! Enviamos um link de confirmação para ${trimmedEmail}. Confirme seu e-mail e volte aqui para entrar.`
                );
                setSignupPassword('');
            }
        } catch (err) {
            const error = err as { message?: string };
            if (error.message?.toLowerCase().includes('already registered')) {
                setAuthError('Este e-mail já possui uma conta cadastrada. Tente entrar.');
            } else {
                setAuthError(error.message || 'Erro ao criar conta. Tente novamente.');
            }
        } finally {
            setAuthSubmitting(false);
        }
    };

    const handleEstadoChange = (value: string) => {
        setEstadoId(value);
        setMunicipioId('');
        if (!value) {
            setMunicipios([]);
        }
    };

    const handleSubmitSolicitacao = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userId) return;

        setFormError(null);
        setFormSuccess(null);

        const trimmedBairro = bairro.trim();
        const trimmedMotivacao = motivacao.trim();

        if (!estadoId || !municipioId) {
            setFormError('Selecione o estado e o município onde você atua.');
            return;
        }
        if (!trimmedBairro) {
            setFormError('Informe o bairro.');
            return;
        }
        if (trimmedMotivacao.length < 20) {
            setFormError('Descreva sua motivação com pelo menos 20 caracteres.');
            return;
        }

        setSubmittingForm(true);
        try {
            await vizinhancaRepo.createSolicitacao({
                user_id: userId,
                estado_id: Number(estadoId),
                municipio_id: Number(municipioId),
                bairro: trimmedBairro,
                motivacao: trimmedMotivacao,
            });
            setFormSuccess(
                'Solicitação enviada com sucesso! Nossa equipe científica analisará seu pedido em breve.'
            );
            setBairro('');
            setMotivacao('');
            await loadConsulenteData();
        } catch (err) {
            console.error('Erro ao enviar solicitação:', err);
            const message =
                err instanceof Error ? err.message : 'Não foi possível enviar sua solicitação.';
            setFormError(message);
        } finally {
            setSubmittingForm(false);
        }
    };

    const handleSignOut = async () => {
        await signOut();
        setSolicitacoes([]);
        setFormSuccess(null);
        setFormError(null);
    };

    if (authLoading) {
        return (
            <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-6">
                <Loader2 size={36} className="animate-spin text-forest-600 mb-3" />
                <p className="text-sm font-medium text-slate-600">Verificando sessão...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-100 text-slate-800 py-10 px-4 sm:px-6">
            <div className="max-w-3xl mx-auto space-y-6">
                {/* Barra superior */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <a
                        href={publicPortalUrl}
                        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-forest-600 transition-colors"
                    >
                        <ArrowLeft size={16} />
                        Voltar para Vizinhança Verde
                    </a>

                    {session && (
                        <button
                            type="button"
                            onClick={() => void handleSignOut()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                            <LogOut size={14} />
                            Sair da conta
                        </button>
                    )}
                </div>

                {/* Banner explicativo do papel */}
                <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl border-t-4 border-forest-600">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-forest-50 text-forest-700 text-xs font-semibold mb-3">
                        <TreePine size={14} />
                        <span>Projeto Vizinhança Verde</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 leading-tight">
                        Torne-se Colaborador de Plantio
                    </h1>
                    <p className="text-sm sm:text-base text-slate-500 mt-2 leading-relaxed">
                        Como Colaborador de Plantio no projeto Vizinhança Verde, você ajuda a arborizar cidades com espécies nativas, registra coordenadas geográficas e fotos de cada muda plantada e contribui diretamente para o Mapa de Reflorestamento validado pela curadoria científica do Veridia Saber.
                    </p>
                </div>

                {/* Estado 1: Não logado */}
                {!session && (
                    <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
                        <div className="flex border-b border-slate-200 gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setAuthMode('login');
                                    setAuthError(null);
                                    setAuthSuccess(null);
                                }}
                                className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                                    authMode === 'login'
                                        ? 'border-forest-600 text-forest-600'
                                        : 'border-transparent text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                Entrar na conta
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setAuthMode('signup');
                                    setAuthError(null);
                                    setAuthSuccess(null);
                                }}
                                className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                                    authMode === 'signup'
                                        ? 'border-forest-600 text-forest-600'
                                        : 'border-transparent text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                Criar conta
                            </button>
                        </div>

                        {authError && (
                            <div className="p-3 rounded-lg bg-red-50 border border-red-100 text-red-600 text-sm flex items-start gap-2.5">
                                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                                <span>{authError}</span>
                            </div>
                        )}

                        {authSuccess && (
                            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 text-sm flex items-start gap-2.5">
                                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                                <span>{authSuccess}</span>
                            </div>
                        )}

                        {authMode === 'login' ? (
                            <div className="space-y-4">
                                <button
                                    type="button"
                                    onClick={() => void handleGoogleLogin()}
                                    disabled={authSubmitting || googleLoading}
                                    className="w-full flex items-center justify-center gap-3 bg-white border border-slate-300 text-slate-700 font-medium py-2.5 px-4 rounded-lg hover:bg-slate-50 hover:border-slate-400 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                    <svg className="w-5 h-5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                                    </svg>
                                    {googleLoading ? 'Conectando...' : 'Entrar com Google'}
                                </button>

                                <div className="relative my-4">
                                    <div className="absolute inset-0 flex items-center">
                                        <div className="w-full border-t border-slate-300" />
                                    </div>
                                    <div className="relative flex justify-center text-sm">
                                        <span className="px-3 bg-white text-slate-500">
                                            ou entre com e-mail
                                        </span>
                                    </div>
                                </div>

                                <form onSubmit={handleEmailLogin} className="space-y-4">
                                    <div>
                                        <label
                                            htmlFor="participar-login-email"
                                            className="block text-sm font-medium text-slate-700 mb-1"
                                        >
                                            E-mail
                                        </label>
                                        <div className="relative">
                                            <Mail
                                                size={18}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                            />
                                            <input
                                                id="participar-login-email"
                                                type="email"
                                                required
                                                value={loginEmail}
                                                onChange={(e) => setLoginEmail(e.target.value)}
                                                placeholder="seu@email.com"
                                                className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-forest-500 focus:border-forest-500 outline-none transition-colors"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="participar-login-password"
                                            className="block text-sm font-medium text-slate-700 mb-1"
                                        >
                                            Senha
                                        </label>
                                        <div className="relative">
                                            <Lock
                                                size={18}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                            />
                                            <input
                                                id="participar-login-password"
                                                type="password"
                                                required
                                                value={loginPassword}
                                                onChange={(e) => setLoginPassword(e.target.value)}
                                                placeholder="Sua senha"
                                                className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-forest-500 focus:border-forest-500 outline-none transition-colors"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={authSubmitting || googleLoading}
                                        className="w-full py-2.5 px-4 bg-forest-600 hover:bg-forest-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                                    >
                                        {authSubmitting ? (
                                            <>
                                                <Loader2 size={16} className="animate-spin" />
                                                Entrando...
                                            </>
                                        ) : (
                                            'Entrar'
                                        )}
                                    </button>
                                </form>
                            </div>
                        ) : (
                            <form onSubmit={handleSignUp} className="space-y-4">
                                <div>
                                    <label
                                        htmlFor="participar-signup-name"
                                        className="block text-sm font-medium text-slate-700 mb-1"
                                    >
                                        Nome completo
                                    </label>
                                    <div className="relative">
                                        <User
                                            size={18}
                                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                        />
                                        <input
                                            id="participar-signup-name"
                                            type="text"
                                            required
                                            value={signupName}
                                            onChange={(e) => setSignupName(e.target.value)}
                                            placeholder="Seu nome completo"
                                            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-forest-500 focus:border-forest-500 outline-none transition-colors"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label
                                        htmlFor="participar-signup-email"
                                        className="block text-sm font-medium text-slate-700 mb-1"
                                    >
                                        E-mail
                                    </label>
                                    <div className="relative">
                                        <Mail
                                            size={18}
                                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                        />
                                        <input
                                            id="participar-signup-email"
                                            type="email"
                                            required
                                            value={signupEmail}
                                            onChange={(e) => setSignupEmail(e.target.value)}
                                            placeholder="seu@email.com"
                                            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-forest-500 focus:border-forest-500 outline-none transition-colors"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label
                                        htmlFor="participar-signup-password"
                                        className="block text-sm font-medium text-slate-700 mb-1"
                                    >
                                        Senha (mínimo 6 caracteres)
                                    </label>
                                    <div className="relative">
                                        <Lock
                                            size={18}
                                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                        />
                                        <input
                                            id="participar-signup-password"
                                            type="password"
                                            required
                                            minLength={6}
                                            value={signupPassword}
                                            onChange={(e) => setSignupPassword(e.target.value)}
                                            placeholder="Crie uma senha"
                                            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-forest-500 focus:border-forest-500 outline-none transition-colors"
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={authSubmitting || googleLoading}
                                    className="w-full py-2.5 px-4 bg-forest-600 hover:bg-forest-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    {authSubmitting ? (
                                        <>
                                            <Loader2 size={16} className="animate-spin" />
                                            Criando conta...
                                        </>
                                    ) : (
                                        'Criar conta e continuar'
                                    )}
                                </button>
                            </form>
                        )}
                    </div>
                )}

                {/* Estado 2: Sessão sem perfil carregado */}
                {session && !profile && (
                    <div className="bg-white rounded-2xl p-8 text-center space-y-4 shadow-xl">
                        <AlertCircle size={36} className="mx-auto text-red-500" />
                        <h2 className="text-xl font-bold text-slate-800">
                            Não foi possível carregar seu perfil
                        </h2>
                        <p className="text-sm text-slate-500">
                            Tente recarregar a página ou sair e entrar novamente.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-3">
                            <button
                                type="button"
                                onClick={() => window.location.reload()}
                                className="px-4 py-2 bg-forest-600 text-white rounded-lg hover:bg-forest-700 transition-colors text-sm font-medium cursor-pointer"
                            >
                                Tentar novamente
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleSignOut()}
                                className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors text-sm font-medium cursor-pointer"
                            >
                                Sair da conta
                            </button>
                        </div>
                    </div>
                )}

                {/* Estado 3: Usuário já possui papel no painel administrativo */}
                {session && profile && profile.role !== 'Consulente' && (
                    <div className="bg-white rounded-2xl p-8 shadow-xl space-y-5 text-center">
                        <div className="w-14 h-14 mx-auto rounded-2xl bg-forest-50 text-forest-600 flex items-center justify-center">
                            <UserCheck size={28} />
                        </div>
                        <div className="space-y-2">
                            <h2 className="text-2xl font-bold text-slate-800">
                                Seu perfil já tem acesso ao painel
                            </h2>
                            <p className="text-sm text-slate-500 max-w-md mx-auto">
                                Olá, <strong className="text-slate-700">{profile.full_name || session.user.email}</strong>. Sua conta possui o perfil{' '}
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                                    {profile.role}
                                </span>{' '}
                                e já pode acessar diretamente o painel administrativo.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => navigate('/')}
                                className="inline-flex items-center gap-2 px-5 py-2.5 bg-forest-600 text-white rounded-lg hover:bg-forest-700 transition-colors text-sm font-medium shadow-sm cursor-pointer"
                            >
                                Ir para o Painel
                                <ArrowRight size={16} />
                            </button>
                        </div>
                    </div>
                )}

                {/* Estado 4: Consulente */}
                {session && profile && profile.role === 'Consulente' && (
                    <div className="space-y-5">
                        {formSuccess && (
                            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-start gap-2.5">
                                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                                <span>{formSuccess}</span>
                            </div>
                        )}

                        {loadingSolicitacoes ? (
                            <div className="bg-white rounded-2xl p-10 flex flex-col items-center justify-center gap-3 shadow-xl">
                                <Loader2 size={28} className="animate-spin text-forest-600" />
                                <p className="text-sm text-slate-500">
                                    Carregando suas solicitações...
                                </p>
                            </div>
                        ) : solicitacoesError ? (
                            <div className="bg-white rounded-2xl p-6 space-y-3 shadow-xl border border-red-100">
                                <div className="flex items-center gap-2 text-red-600 font-semibold text-sm">
                                    <AlertCircle size={18} />
                                    <span>{solicitacoesError}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => void loadConsulenteData()}
                                    className="px-4 py-2 bg-forest-600 text-white rounded-lg text-xs font-medium hover:bg-forest-700 transition-colors cursor-pointer"
                                >
                                    Tentar novamente
                                </button>
                            </div>
                        ) : pendingSolicitacao ? (
                            <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
                                <div className="flex items-start gap-4">
                                    <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                                        <Clock size={24} />
                                    </div>
                                    <div>
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 mb-2">
                                            Pendente
                                        </span>
                                        <h2 className="text-xl font-bold text-slate-800">
                                            Solicitação em análise
                                        </h2>
                                        <p className="text-sm text-slate-500 mt-1">
                                            Recebemos seu pedido para atuar como Colaborador de Plantio. Nossa equipe está avaliando as informações enviadas.
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                                            <MapPin size={14} className="text-forest-600" />
                                            Região informada
                                        </span>
                                        <p className="text-sm font-semibold text-slate-800">
                                            {pendingSolicitacao.bairro}
                                            {pendingSolicitacao.municipios?.nome
                                                ? `, ${pendingSolicitacao.municipios.nome}`
                                                : ''}
                                            {pendingSolicitacao.estados?.uf
                                                ? ` - ${pendingSolicitacao.estados.uf}`
                                                : ''}
                                        </p>
                                    </div>

                                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                                            <Calendar size={14} className="text-forest-600" />
                                            Data do envio
                                        </span>
                                        <p className="text-sm font-semibold text-slate-800">
                                            {formatDateTimeBR(pendingSolicitacao.created_at)}
                                        </p>
                                    </div>
                                </div>

                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
                                    <span className="text-xs font-semibold text-slate-700 block">
                                        Motivação enviada
                                    </span>
                                    <p className="text-sm text-slate-600 whitespace-pre-wrap leading-relaxed">
                                        {pendingSolicitacao.motivacao}
                                    </p>
                                </div>

                                <div className="pt-2">
                                    <a
                                        href={publicPortalUrl}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-forest-600 text-white rounded-lg hover:bg-forest-700 transition-colors text-sm font-medium"
                                    >
                                        <ArrowLeft size={16} />
                                        Voltar ao portal público
                                    </a>
                                </div>
                            </div>
                        ) : (
                            <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
                                <div>
                                    <div className="flex items-center gap-2 text-xs font-semibold text-forest-600 mb-1">
                                        <Sprout size={15} />
                                        <span>Formulário de adesão</span>
                                    </div>
                                    <h2 className="text-xl font-bold text-slate-800">
                                        Solicitar acesso como Colaborador de Plantio
                                    </h2>
                                    <p className="text-sm text-slate-500 mt-1">
                                        Conte onde você pretende atuar e o motivo do seu interesse no projeto Vizinhança Verde.
                                    </p>
                                </div>

                                {lastRejectedSolicitacao && (
                                    <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm space-y-1">
                                        <p className="font-semibold text-xs uppercase tracking-wide">
                                            Observação da análise anterior ({formatDateTimeBR(lastRejectedSolicitacao.analisado_em || lastRejectedSolicitacao.created_at)})
                                        </p>
                                        <p>
                                            {lastRejectedSolicitacao.motivo_recusa ||
                                                'Sua solicitação anterior não foi aprovada. Você pode revisar seus dados e enviar uma nova solicitação.'}
                                        </p>
                                    </div>
                                )}

                                {formError && (
                                    <div className="p-3 rounded-lg bg-red-50 border border-red-100 text-red-600 text-sm flex items-start gap-2.5">
                                        <AlertCircle size={18} className="shrink-0 mt-0.5" />
                                        <span>{formError}</span>
                                    </div>
                                )}

                                <form onSubmit={handleSubmitSolicitacao} className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label
                                                htmlFor="solicitacao-estado"
                                                className="block text-sm font-medium text-slate-700 mb-1"
                                            >
                                                Estado *
                                            </label>
                                            <select
                                                id="solicitacao-estado"
                                                required
                                                value={estadoId}
                                                onChange={(e) => handleEstadoChange(e.target.value)}
                                                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 focus:ring-2 focus:ring-forest-500 focus:border-forest-500 outline-none transition-colors"
                                            >
                                                <option value="">Selecione o estado</option>
                                                {estados.map((est) => (
                                                    <option key={est.id} value={String(est.id)}>
                                                        {est.nome} ({est.uf})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="solicitacao-municipio"
                                                className="block text-sm font-medium text-slate-700 mb-1"
                                            >
                                                Município *
                                            </label>
                                            <select
                                                id="solicitacao-municipio"
                                                required
                                                value={municipioId}
                                                onChange={(e) => setMunicipioId(e.target.value)}
                                                disabled={!estadoId || loadingMunicipios}
                                                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 focus:ring-2 focus:ring-forest-500 focus:border-forest-500 outline-none transition-colors disabled:opacity-50 disabled:bg-slate-50"
                                            >
                                                <option value="">
                                                    {loadingMunicipios
                                                        ? 'Carregando municípios...'
                                                        : estadoId
                                                          ? 'Selecione o município'
                                                          : 'Selecione primeiro o estado'}
                                                </option>
                                                {municipios.map((mun) => (
                                                    <option key={mun.id} value={String(mun.id)}>
                                                        {mun.nome}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="solicitacao-bairro"
                                            className="block text-sm font-medium text-slate-700 mb-1"
                                        >
                                            Bairro *
                                        </label>
                                        <input
                                            id="solicitacao-bairro"
                                            type="text"
                                            required
                                            value={bairro}
                                            onChange={(e) => setBairro(e.target.value)}
                                            placeholder="Ex.: Tijuca, Centro, Copacabana..."
                                            className="w-full px-3.5 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-forest-500 focus:border-forest-500 outline-none transition-colors"
                                        />
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label
                                                htmlFor="solicitacao-motivacao"
                                                className="block text-sm font-medium text-slate-700"
                                            >
                                                Por que você quer fazer parte do Vizinhança Verde? *
                                            </label>
                                            <span className="text-[11px] text-slate-500">
                                                {motivacao.trim().length}/20 mín.
                                            </span>
                                        </div>
                                        <textarea
                                            id="solicitacao-motivacao"
                                            rows={4}
                                            required
                                            minLength={20}
                                            value={motivacao}
                                            onChange={(e) => setMotivacao(e.target.value)}
                                            placeholder="Conte sua motivação, experiência com plantios ou como pretende contribuir na sua região..."
                                            className="w-full px-3.5 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-forest-500 focus:border-forest-500 outline-none transition-colors resize-y"
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={submittingForm}
                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-forest-600 hover:bg-forest-700 text-white font-medium rounded-lg transition-colors disabled:opacity-50 shadow-sm cursor-pointer"
                                    >
                                        {submittingForm ? (
                                            <>
                                                <Loader2 size={16} className="animate-spin" />
                                                Enviando solicitação...
                                            </>
                                        ) : (
                                            <>
                                                <Send size={16} />
                                                Enviar solicitação
                                            </>
                                        )}
                                    </button>
                                </form>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
