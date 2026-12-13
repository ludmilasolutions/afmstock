import React, { useState, useMemo } from 'react';
import { HELP_ARTICLES, HELP_CATEGORIES, HelpCategory } from '@/data/helpGuideData';
import { SearchEngine } from '@/search/searchEngine';
import { Search, HelpCircle, Lightbulb, CheckCircle2, BookOpen, X } from 'lucide-react';

export const HelpGuideView: React.FC = () => {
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
      {/* Encabezado informativo */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/80 shadow-xs flex flex-col gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center flex-shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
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
            className="w-full bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-2xl pl-11 pr-10 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 focus:bg-white transition-all"
          />
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda de ayuda"
              className="p-1 text-slate-400 hover:text-slate-600 absolute right-3 top-3 rounded-lg cursor-pointer"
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
        <div className="bg-white rounded-3xl p-10 border border-dashed border-slate-200 text-center flex flex-col items-center gap-2">
          <HelpCircle className="w-8 h-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-800">No encontramos temas con esa búsqueda</p>
          <p className="text-xs text-slate-500">Probá con palabras simples como "entrada", "salida", "ajustar" o "archivar".</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredArticles.map((art) => (
            <article
              key={art.id}
              className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                  {art.category}
                </span>
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-900">{art.title}</h3>
                <p className="text-xs md:text-sm text-slate-600 mt-1">{art.summary}</p>
              </div>

              {art.steps && art.steps.length > 0 && (
                <ol className="flex flex-col gap-2 mt-1">
                  {art.steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-xs md:text-sm">
                      <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px] flex items-center justify-center flex-shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div>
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
                  <span>{art.example}</span>
                </div>
              )}

              {art.tip && (
                <div className="bg-amber-50/70 border border-amber-200/70 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <span>{art.tip}</span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
