import React, { useState, useMemo } from 'react';
import { HELP_ARTICLES, HELP_CATEGORIES, HelpCategory } from '@/data/helpGuideData';
import { INTERACTIVE_TUTORIALS, resetAllAutoGuides, type InteractiveTutorial } from '@/data/tutorialsData';
import { SearchEngine } from '@/search/searchEngine';
import { Search, HelpCircle, Lightbulb, CheckCircle2, BookOpen, X, Play, FlaskConical, Clock } from 'lucide-react';

interface HelpGuideViewProps {
  onStartTutorial?: (tutorial: InteractiveTutorial) => void;
  onOpenPractice?: () => void;
  completedTutorials?: string[];
}

export const HelpGuideView: React.FC<HelpGuideViewProps> = ({
  onStartTutorial,
  onOpenPractice,
  completedTutorials = [],
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<HelpCategory | 'Todas'>('Todas');

  const filteredArticles = useMemo(() => {
    const qNorm = SearchEngine.normalizeText(query.trim());
    return HELP_ARTICLES.filter((art) => {
      if (selectedCategory !== 'Todas' && art.category !== selectedCategory) return false;
      if (!qNorm) return true;
      const haystack = SearchEngine.normalizeText(
        [
          art.title,
          art.summary,
          art.category,
          art.example || '',
          art.tip || '',
          art.keywords.join(' '),
          ...(art.steps?.map((s) => `${s.title} ${s.detail}`) || []),
        ].join(' ')
      );
      return qNorm.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [query, selectedCategory]);

  return (
    <div className="flex flex-col gap-5">
      {/* Centro de Aprendizaje Interactivo */}
      <div className="afm-panel bg-gradient-to-br from-indigo-50 via-white to-slate-50 p-5 md:p-6 border-indigo-200/80 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
              Centro de Aprendizaje · AFM STOCK v4.3.0
            </span>
            <h1 className="text-lg md:text-xl font-extrabold text-slate-900 mt-0.5">
              Aprendé a usar AFM STOCK
            </h1>
            <p className="text-xs md:text-sm text-slate-600 mt-0.5">
              Recorridos interactivos paso a paso sobre la pantalla real, o practicá sin riesgo en el Modo Práctica.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            {onOpenPractice && (
              <button
                onClick={onOpenPractice}
                className="inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs sm:text-sm font-bold shadow-xs cursor-pointer transition-colors"
              >
                <FlaskConical className="w-4 h-4" />
                Abrir Modo Práctica Seguro
              </button>
            )}
            <ResetGuidesButton />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {INTERACTIVE_TUTORIALS.map((tut) => {
            const done = completedTutorials.includes(tut.id);
            return (
              <div
                key={tut.id}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col justify-between gap-3 hover:border-indigo-300 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="text-indigo-600">#{tut.number} · {tut.category}</span>
                    <span className="text-slate-500 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {tut.duration}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1 [overflow-wrap:anywhere]">{tut.title}</h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-snug [overflow-wrap:anywhere]">{tut.shortDesc}</p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  {done ? (
                    <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Completado
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">Pendiente</span>
                  )}
                  {onStartTutorial && (
                    <button
                      onClick={() => onStartTutorial(tut)}
                      className="inline-flex items-center justify-center gap-1 min-h-10 px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      {done ? 'Repetir' : 'Iniciar'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Encabezado informativo */}
      <div className="afm-panel p-5 md:p-6 flex flex-col gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center flex-shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base md:text-lg font-bold text-slate-900">
              Ayuda y Guía de Uso del Depósito
            </h2>
            <p className="text-xs md:text-sm text-slate-600 mt-0.5">
              Explicaciones breves y ejemplos prácticos para usar AFM STOCK todos los días. Disponible incluso sin conexión.
            </p>
          </div>
        </div>

        {/* Buscador de ayuda */}
        <div className="relative">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscá tu duda... Ej: revertir, archivar, salida, sin internet, exportar"
            aria-label="Buscar en la guía de ayuda"
            className="afm-input w-full min-h-11 bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-2xl pl-11 pr-11 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 focus:bg-white transition-all"
          />
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda de ayuda"
              className="p-2 text-slate-400 hover:text-slate-600 absolute right-2 top-2 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Categorías */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => setSelectedCategory('Todas')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              selectedCategory === 'Todas'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Todas ({HELP_ARTICLES.length})
          </button>
          {HELP_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Artículos */}
      {filteredArticles.length === 0 ? (
        <div className="afm-panel p-10 border-dashed text-center flex flex-col items-center gap-2">
          <HelpCircle className="w-8 h-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-800">No encontramos temas con esa búsqueda</p>
          <p className="text-xs text-slate-500">Probá con palabras simples como "entrada", "salida", "ajustar" o "archivar".</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredArticles.map((art) => (
            <article
              key={art.id}
              className="afm-panel p-5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                  {art.category}
                </span>
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-900 [overflow-wrap:anywhere]">{art.title}</h3>
                <p className="text-xs md:text-sm text-slate-600 mt-1 [overflow-wrap:anywhere]">{art.summary}</p>
              </div>

              {art.steps && art.steps.length > 0 && (
                <ol className="flex flex-col gap-2 mt-1">
                  {art.steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-xs md:text-sm">
                      <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px] flex items-center justify-center flex-shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <strong className="text-slate-800">{step.title}:</strong>{' '}
                        <span className="text-slate-600">{step.detail}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}

              {art.example && (
                <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-xl p-3 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <span className="[overflow-wrap:anywhere]">{art.example}</span>
                </div>
              )}

              {art.tip && (
                <div className="bg-amber-50/70 border border-amber-200/70 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <span className="[overflow-wrap:anywhere]">{art.tip}</span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

function ResetGuidesButton() {
  const [reactivated, setReactivated] = useState(false);

  return (
    <button
      onClick={() => {
        resetAllAutoGuides();
        setReactivated(true);
      }}
      className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
    >
      {reactivated ? (
        <>
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          Guías automáticas reactivadas
        </>
      ) : (
        'Reactivar guías automáticas'
      )}
    </button>
  );
}
