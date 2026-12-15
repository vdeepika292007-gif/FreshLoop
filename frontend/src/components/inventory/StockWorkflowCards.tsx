import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, PackagePlus, Boxes, ClipboardList, ArrowRight } from 'lucide-react';

export type ActiveWorkflowCard = 'add-ingredient' | 'receive-batch' | 'inventory' | 'count-stock';

interface StockWorkflowCardsProps {
  activeCard: ActiveWorkflowCard;
  canManageIngredients?: boolean;
  onAddIngredient?: () => void;
  onReceiveBatch?: () => void;
}

export const StockWorkflowCards: React.FC<StockWorkflowCardsProps> = ({
  activeCard,
  canManageIngredients = true,
  onAddIngredient,
  onReceiveBatch,
}) => {
  const navigate = useNavigate();

  const cards = [
    {
      id: 'add-ingredient' as const,
      title: 'Add Ingredient',
      description: canManageIngredients
        ? 'Create the ingredient record in your catalogue.'
        : 'View ingredient catalogue records.',
      icon: Plus,
      onClick: () => {
        if (onAddIngredient && canManageIngredients) {
          onAddIngredient();
        } else {
          navigate(canManageIngredients ? '/app/ingredients?action=add' : '/app/ingredients');
        }
      },
    },
    {
      id: 'receive-batch' as const,
      title: 'Receive Stock Batch',
      description: 'Record an actual delivery of that ingredient.',
      icon: PackagePlus,
      onClick: () => {
        if (onReceiveBatch) {
          onReceiveBatch();
        } else {
          navigate('/app/batches?action=receive');
        }
      },
    },
    {
      id: 'inventory' as const,
      title: 'Inventory',
      description: 'View currently recorded stock and batch lots.',
      icon: Boxes,
      onClick: () => navigate('/app/batches'),
    },
    {
      id: 'count-stock' as const,
      title: 'Count Stock',
      description: 'Physically count stock and record actual quantities.',
      icon: ClipboardList,
      onClick: () => navigate('/app/spot-counts'),
    },
  ];

  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs"
      role="navigation"
      aria-label="Stock workflow shortcuts"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        const isActive = activeCard === card.id;
        return (
          <button
            key={card.id}
            type="button"
            onClick={card.onClick}
            aria-current={isActive ? 'step' : undefined}
            className={`group w-full text-left p-3 rounded-lg border transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-forest-600 focus-visible:ring-offset-1 ${
              isActive
                ? 'bg-forest-50/80 border-forest-300 ring-1 ring-forest-200 hover:border-forest-500 hover:bg-forest-50'
                : 'bg-white border-gray-200 hover:border-forest-400 hover:bg-forest-50/30 hover:shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span
                className={`font-semibold flex items-center gap-1.5 ${
                  isActive ? 'text-forest-900' : 'text-charcoal-900 group-hover:text-forest-900'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? 'text-forest-700' : 'text-charcoal-500 group-hover:text-forest-700'
                  }`}
                />
                {card.title}
              </span>
              <ArrowRight
                className={`w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                  isActive ? 'text-forest-700' : 'text-charcoal-400 group-hover:text-forest-700'
                }`}
              />
            </div>
            <span className={`block leading-snug ${isActive ? 'text-forest-800' : 'text-charcoal-500'}`}>
              {card.description}
            </span>
          </button>
        );
      })}
    </div>
  );
};
