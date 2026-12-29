import { useNavigate } from 'react-router-dom';
import { BookOpen, TreePine, ArrowRight, Activity } from 'lucide-react';

export default function ContentHub() {
    const navigate = useNavigate();

    return (
        <div className="space-y-8 animate-fade-in-up">
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Central de Conteúdo</h1>
                <p className="text-gray-500">
                    Gerencie os módulos educativos e os guias territoriais publicados na plataforma Veridia Saber.
                </p>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <Activity size={20} className="text-forest-600" />
                    Módulos de Conteúdo
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <button
                        type="button"
                        onClick={() => navigate('/conteudo-didatico')}
                        className="text-left bg-emerald-50 border border-emerald-100 rounded-xl p-6 hover:shadow-md transition-colors group flex flex-col justify-between gap-6 cursor-pointer"
                    >
                        <div className="space-y-4">
                            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm">
                                <BookOpen className="text-emerald-600" size={24} />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">Conteúdo Didático</h3>
                                <p className="text-sm text-gray-600 mt-1 leading-relaxed">
                                    Morfologia vegetal, órgãos e tópicos educativos exibidos na seção Aprenda Mais do aplicativo.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 text-sm font-medium text-forest-700 group-hover:text-forest-800">
                            <span>Acessar Conteúdo Didático</span>
                            <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => navigate('/conteudo/vizinhanca-verde')}
                        className="text-left bg-teal-50 border border-teal-100 rounded-xl p-6 hover:shadow-md transition-colors group flex flex-col justify-between gap-6 cursor-pointer"
                    >
                        <div className="space-y-4">
                            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm">
                                <TreePine className="text-teal-600" size={24} />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">Vizinhança Verde (Biomas)</h3>
                                <p className="text-sm text-gray-600 mt-1 leading-relaxed">
                                    Guias de plantio, cuidados técnicos, dispositivos legais, bibliografia e espécies nativas por bioma.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 text-sm font-medium text-teal-700 group-hover:text-teal-800">
                            <span>Gerenciar Biomas</span>
                            <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                        </div>
                    </button>
                </div>
            </div>
        </div>
    );
}
