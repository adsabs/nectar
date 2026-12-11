import { IExportFormat, MostUsedExportFormats } from '@/api/export/types';
import { CustomFormat } from '@/api/user/types';
import { AppMode } from '@/types';

export const DISCIPLINE_CITATION_DEFAULTS = {
  [AppMode.ASTROPHYSICS]: 'bibtex',
  [AppMode.HELIOPHYSICS]: 'agu',
  [AppMode.PLANET_SCIENCE]: 'icarus',
  [AppMode.EARTH_SCIENCE]: 'agu',
  [AppMode.GENERAL]: 'agu',
  [AppMode.BIO_PHYSICAL]: 'apsj',
} satisfies Record<AppMode, string>;

export interface ResolvedCitationFormat {
  id: string;
  name: string;
  asHtml: boolean;
  isInModal: boolean;
  customFormat?: string;
  customFormatId?: string;
}

export interface ResolveCitationFormatInput {
  isAuthenticated: boolean;
  defaultExportFormatLabel: string;
  customFormats: CustomFormat[];
  appMode: AppMode;
  formats: IExportFormat[];
}

const FALLBACK_CITATION_FORMAT_ID = 'agu';

const COPY_CITATION_OVERRIDE_PREFIX = 'copy:';

export const encodeCopyCitationOverride = (formatId: string): string => `${COPY_CITATION_OVERRIDE_PREFIX}${formatId}`;

export const decodeCopyCitationOverride = (stored: string | undefined | null): string | null => {
  if (!stored || !stored.startsWith(COPY_CITATION_OVERRIDE_PREFIX)) {
    return null;
  }

  const id = stored.slice(COPY_CITATION_OVERRIDE_PREFIX.length);

  return id === '' ? null : id;
};

const disciplineDefaultsById = DISCIPLINE_CITATION_DEFAULTS as Record<string, string>;

export const disciplineCitationFormatId = (mode?: string): string =>
  disciplineDefaultsById[mode ?? ''] ?? FALLBACK_CITATION_FORMAT_ID;

export interface ResolveRouteFormatInput {
  requested?: string | string[];
  availableIds: string[];
  fallbackId: string;
}

export const resolveRouteFormat = ({ requested, availableIds, fallbackId }: ResolveRouteFormatInput): string => {
  if (typeof requested === 'string' && availableIds.includes(requested)) {
    return requested;
  }

  if (availableIds.length === 0 || availableIds.includes(fallbackId)) {
    return fallbackId;
  }

  return availableIds.includes(FALLBACK_CITATION_FORMAT_ID) ? FALLBACK_CITATION_FORMAT_ID : fallbackId;
};

const findByName = (formats: IExportFormat[], name: string): IExportFormat | undefined =>
  formats.find((format) => format.name === name);

const findById = (formats: IExportFormat[], id: string): IExportFormat | undefined =>
  formats.find((format) => format.route.substring(1) === id);

const isInModal = (id: string): boolean => (MostUsedExportFormats as readonly string[]).includes(id);

const fromManifest = (format: IExportFormat): ResolvedCitationFormat => {
  const id = format.route.substring(1);

  return {
    id,
    name: format.name,
    asHtml: format.type === 'HTML',
    isInModal: isInModal(id),
  };
};

const resolvedCustomFormat = (saved: CustomFormat): ResolvedCitationFormat => ({
  id: 'custom',
  name: saved.name,
  asHtml: false,
  isInModal: false,
  customFormat: saved.code,
  customFormatId: saved.id,
});

const disciplineDefault = (appMode: AppMode, formats: IExportFormat[]): ResolvedCitationFormat => {
  const id = DISCIPLINE_CITATION_DEFAULTS[appMode];
  const option = findById(formats, id);

  if (option) {
    return fromManifest(option);
  }

  const aguOption = findById(formats, FALLBACK_CITATION_FORMAT_ID);

  if (aguOption) {
    return fromManifest(aguOption);
  }

  return { id, name: id, asHtml: false, isInModal: false };
};

export interface ResolveCopyCitationOverrideInput {
  stored?: string;
  formats: IExportFormat[];
}

export const resolveCopyCitationOverride = (input: ResolveCopyCitationOverrideInput): ResolvedCitationFormat | null => {
  const id = decodeCopyCitationOverride(input.stored);

  if (id === null || !isInModal(id)) {
    return null;
  }

  const option = findById(input.formats, id);

  return option ? fromManifest(option) : null;
};

export const resolveCitationFormat = (input: ResolveCitationFormatInput): ResolvedCitationFormat => {
  const { isAuthenticated, defaultExportFormatLabel, customFormats, appMode, formats } = input;

  if (!isAuthenticated) {
    return disciplineDefault(appMode, formats);
  }

  const option = findByName(formats, defaultExportFormatLabel);

  if (!option) {
    return disciplineDefault(appMode, formats);
  }

  if (option.route !== '/custom') {
    return fromManifest(option);
  }

  const saved = customFormats?.[0];

  if (!saved) {
    return disciplineDefault(appMode, formats);
  }

  return resolvedCustomFormat(saved);
};

export interface ResolveCopyCitationFormatInput extends ResolveCitationFormatInput {
  storedCopyCitationFormat?: string;
}

export const resolveCopyCitationFormat = (input: ResolveCopyCitationFormatInput): ResolvedCitationFormat => {
  if (!input.isAuthenticated) {
    return resolveCitationFormat(input);
  }

  const override = resolveCopyCitationOverride({ stored: input.storedCopyCitationFormat, formats: input.formats });

  return override ?? resolveCitationFormat(input);
};
