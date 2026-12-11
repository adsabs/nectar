import { MouseEvent, ReactElement } from 'react';
import { MenuDropdown } from './MenuDropdown';
import { ItemItem, ItemType, ListType } from './types';
import { isBrowser } from '@/utils/common/guards';

export const items: ItemType[] = [
  {
    id: 'browse',
    path: '/browse',
    label: 'Collections',
  },
  {
    id: 'journalsdb',
    path: '/journalsdb',
    label: 'Publications',
  },
  {
    id: 'historical',
    path: '/historical',
    label: 'Historical Astronomy Literature',
  },
  {
    id: 'scan',
    path: '/scan',
    label: 'Historical Astronomy Scans',
  },
];

interface IExploreDropdown {
  type: ListType;
  onFinished?: () => void;
}

export const ExploreDropdown = (props: IExploreDropdown): ReactElement => {
  const { type, onFinished } = props;

  const handleSelect = (e: MouseEvent<HTMLElement>) => {
    const id = (e.target as HTMLElement).dataset['id'];
    if (isBrowser()) {
      window.open((items.find((item) => item !== 'divider' && id === item.id) as ItemItem).path, '_blank', 'noopener');
      if (onFinished) {
        onFinished();
      }
    }
  };

  return <MenuDropdown id="tools" type={type} label="Explore" items={items} onSelect={handleSelect} />;
};
