import { ChangeEvent, Dispatch, useState } from 'react';
import { Box, Checkbox, Stack, Text } from '@chakra-ui/react';

import { encodeCopyCitationOverride, resolveCopyCitationOverride } from '@/lib/citationFormat';
import { useColorModeColors } from '@/lib/useColorModeColors';
import { ExportFormatOption, useExportFormats } from '@/lib/useExportFormats';
import { useSettings } from '@/lib/useSettings';
import { Select } from '@/components/Select';

import { UserDataSetterEvent } from './types';

export interface ICopyCitationFormatFieldProps {
  exportFormatOption: ExportFormatOption;
  dispatch: Dispatch<UserDataSetterEvent>;
}

export const CopyCitationFormatField = ({ exportFormatOption, dispatch }: ICopyCitationFormatFieldProps) => {
  const colors = useColorModeColors();
  const { settings: userSettings } = useSettings({ suspense: false });
  const { formatOptions, getFormatOptionById, format: manifestFormats } = useExportFormats();

  const persisted =
    resolveCopyCitationOverride({
      stored: userSettings.defaultCitationFormat,
      customFormats: userSettings.customFormats,
      formats: manifestFormats,
    })?.id ?? null;

  const [overrideId, setOverrideId] = useState(persisted);
  const [lastPersisted, setLastPersisted] = useState(persisted);
  const [rememberedId, setRememberedId] = useState(persisted);

  if (persisted !== lastPersisted) {
    setLastPersisted(persisted);
    setOverrideId(persisted);
  }

  const handleToggle = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const next = rememberedId ?? exportFormatOption.id;
      setOverrideId(next);
      dispatch({ type: 'SET_COPY_CITATION_FORMAT', payload: encodeCopyCitationOverride(next) });
    } else {
      setOverrideId(null);
      dispatch({ type: 'SET_COPY_CITATION_FORMAT', payload: '' });
    }
  };

  const handleSelectFormat = (option: ExportFormatOption) => {
    setOverrideId(option.id);
    setRememberedId(option.id);
    dispatch({ type: 'SET_COPY_CITATION_FORMAT', payload: encodeCopyCitationOverride(option.id) });
  };

  return (
    <Stack direction="column" spacing={4} mt={6}>
      <Text size="md" fontWeight="bold">
        Copy Citation
      </Text>
      <Checkbox
        isChecked={overrideId !== null}
        onChange={handleToggle}
        inputProps={{ 'aria-controls': 'copy-citation-format-field', 'aria-expanded': overrideId !== null }}
      >
        Use a different format for Copy Citation
      </Checkbox>
      {overrideId === null ? (
        <Text fontSize={['sm', 'md']} color="gray.500">
          {`Uses ${exportFormatOption.label}, matching your default export format.`}
        </Text>
      ) : (
        <Box id="copy-citation-format-field" pl={{ base: 3, md: 6 }} borderLeftWidth="2px" borderColor={colors.border}>
          <Select<ExportFormatOption>
            name="copyCitationFormat"
            label="Copy Citation Format"
            hideLabel={false}
            id="copy-citation-format-selector"
            data-testid="copy-citation-format-selector"
            options={formatOptions}
            value={getFormatOptionById(overrideId)}
            onChange={handleSelectFormat}
            stylesTheme="default"
          />
          <Text fontSize={['sm', 'md']} color="gray.500" mt={2}>
            This format is independent of your default export format.
          </Text>
        </Box>
      )}
    </Stack>
  );
};
