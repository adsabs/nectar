import {
  Flex,
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
  Tooltip,
  useClipboard,
  useDisclosure,
  useToast,
} from '@chakra-ui/react';
import { LockIcon, UnlockIcon } from '@chakra-ui/icons';
import { processLinkData } from '@/components/AbstractSources/linkGenerator';
import { SimpleAction } from '@/components/Orcid/SimpleAction';
import { Bars4Icon, CircleStackIcon, DocumentTextIcon, ShareIcon } from '@heroicons/react/24/outline';
import { useRouter } from 'next/router';
import { MouseEventHandler, ReactElement, useEffect, useState } from 'react';
import { isBrowser } from '@/utils/common/guards';
import { IDocsEntity } from '@/api/search/types';
import { CopyMenuItem } from '@/components/CopyButton';
import { useGetExportCitation } from '@/api/export/export';
import { getBibtexExportParams } from '@/api/export/getBibtexExportParams';
import { useCitationFormat } from '@/lib/useCitationFormat';
import { useExternalLinkTarget } from '@/lib/useExternalLinkTarget';
import { useSettings } from '@/lib/useSettings';
import { sendGTMEvent } from '@next/third-parties/google';
import { closeFullTextTimingSpan } from '@/lib/performance';

export interface IItemResourceDropdownsProps {
  doc: IDocsEntity;
  rank?: number;
}

export interface IItem {
  id: string;
  label: ReactElement | string;
  path?: string;
  name?: string;
  isOpen?: boolean;
}

export const ItemResourceDropdowns = ({ doc, rank }: IItemResourceDropdownsProps): ReactElement => {
  const router = useRouter();
  const toast = useToast();
  const { isOpen: isShareOpen, onOpen: onShareOpen, onClose: onShareClose } = useDisclosure();
  const [isFullTextOpen, setIsFullTextOpen] = useState(false);
  const [isRefsOpen, setIsRefsOpen] = useState(false);
  const [isDataOpen, setIsDataOpen] = useState(false);
  const { settings } = useSettings();
  const { format } = useCitationFormat();
  const externalLinkTarget = useExternalLinkTarget();

  const { data: citationData } = useGetExportCitation(
    {
      format: format.id,
      customFormat: format.customFormat,
      bibcode: [doc.bibcode],
      ...getBibtexExportParams(settings, format.id),
    },
    { enabled: isShareOpen && !!doc.bibcode },
  );

  const citation = citationData?.export ?? '';

  const { hasCopied, onCopy, setValue, value } = useClipboard('');

  useEffect(() => {
    if (value !== '') {
      onCopy();
    }
  }, [value, onCopy]);

  useEffect(() => {
    if (hasCopied) {
      toast({ status: 'info', title: 'Copied to Clipboard' });
      setValue('');
    }
  }, [hasCopied, setValue, toast]);

  const encodedCanonicalID = doc?.bibcode ? encodeURIComponent(doc.bibcode) : '';

  let fullSourceItems: IItem[] = [];

  let dataProductItems: IItem[] = [];

  // full text resources and data products
  const sources = processLinkData(doc, settings.link_server);
  if (sources) {
    const fullTextSources = sources.fullTextSources;
    const dataProducts = sources.dataProducts;

    fullSourceItems = fullTextSources.map((source) => ({
      label: source.open ? (
        <>
          <UnlockIcon color="green.600" mr={1} />
          {` ${source.name}`}
        </>
      ) : (
        <>
          <LockIcon mr={1} />
          {` ${source.name}`}
        </>
      ),
      path: source.url,
      id: `fullText-${source.name}`,
      name: source.name,
      isOpen: source.open,
    }));

    dataProductItems = dataProducts.map((dp) => ({
      label: dp.name,
      path: dp.url,
      id: `dataProd-${dp.name}`,
    }));
  }

  // citations and references
  const num_references = typeof doc.reference_count === 'number' ? doc.reference_count : 0;
  const num_citations = typeof doc.citation_count === 'number' ? doc.citation_count : 0;

  const referenceItems: IItem[] = [];
  if (num_citations > 0) {
    referenceItems.push({
      id: `ref-dropdown-cit-${doc.bibcode}`,
      label: `Citations (${num_citations})`,
      path: `/abs/${encodedCanonicalID}/citations`,
    });
  }

  if (num_references > 0) {
    referenceItems.push({
      id: `ref-dropdown-ref-${doc.bibcode}`,
      label: `References (${num_references})`,
      path: `/abs/${encodedCanonicalID}/references`,
    });
  }

  const handleResourceClick: MouseEventHandler<HTMLElement> = (e) => {
    const id = e.currentTarget.dataset['id'];
    const item = fullSourceItems.find((i) => id === i.id);
    if (isBrowser() && item?.path) {
      sendGTMEvent({
        event: 'full_text_click',
        source_name: item.name,
        is_open_access: item.isOpen ?? false,
        bibcode: doc.bibcode,
        ...(rank !== undefined && { rank }),
      });
      closeFullTextTimingSpan();
      window.open(item.path, externalLinkTarget, 'noopener');
    }
  };

  const handleReferenceClick: MouseEventHandler<HTMLElement> = (e) => {
    const id = e.currentTarget.dataset['id'];
    const path = referenceItems.find((item) => id === item.id)?.path;
    if (isBrowser() && path) {
      void router.push(path);
    }
  };

  const handleDataProductClick: MouseEventHandler<HTMLElement> = (e) => {
    const id = e.currentTarget.dataset['id'];
    const path = dataProductItems.find((item) => id === item.id)?.path;
    if (isBrowser() && path) {
      window.open(path, externalLinkTarget, 'noopener');
    }
  };

  const handleCopyAbstractUrl = () => {
    setValue(`${process.env.NEXT_PUBLIC_BASE_CANONICAL_URL}/abs/${encodedCanonicalID}/abstract`);
  };

  const handleCitationCopied = () => {
    if (!!citation) {
      toast({ status: 'info', title: 'Copied to Clipboard' });
    } else {
      toast({ status: 'error', title: 'There was a problem fetching citation. Try reloading the page.' });
    }
  };

  return (
    <Flex direction="row" data-tour="quick-icons">
      {/* orcid menu */}
      <SimpleAction doc={doc} />
      {/* full resources menu */}

      <Menu variant="compact" onOpen={() => setIsFullTextOpen(true)} onClose={() => setIsFullTextOpen(false)}>
        <Tooltip label="Full text sources" isDisabled={isFullTextOpen}>
          <MenuButton
            as={IconButton}
            aria-label={fullSourceItems.length > 0 ? 'Full text sources' : 'No full text sources'}
            icon={<DocumentTextIcon width="20px" height="20px" />}
            isDisabled={fullSourceItems.length === 0}
            variant="link"
            size="sm"
          />
        </Tooltip>
        {fullSourceItems.length > 0 && (
          <Portal>
            <MenuList>
              {fullSourceItems.map((item) => (
                <MenuItem key={item.id} data-id={item.id} onClick={handleResourceClick}>
                  {item.label}
                </MenuItem>
              ))}
            </MenuList>
          </Portal>
        )}
      </Menu>

      {/* reference and citation items menu */}
      <Menu variant="compact" onOpen={() => setIsRefsOpen(true)} onClose={() => setIsRefsOpen(false)}>
        <Tooltip label="References and citations" isDisabled={isRefsOpen}>
          <MenuButton
            as={IconButton}
            aria-label={referenceItems.length > 0 ? 'References and citations' : 'No references and citations'}
            icon={<Bars4Icon width="20px" height="20" />}
            isDisabled={referenceItems.length === 0}
            variant="link"
            size="sm"
          />
        </Tooltip>
        {referenceItems.length > 0 && (
          <Portal>
            <MenuList>
              {referenceItems.map((item) => (
                <MenuItem key={item.id} data-id={item.id} onClick={handleReferenceClick}>
                  {item.label}
                </MenuItem>
              ))}
            </MenuList>
          </Portal>
        )}
      </Menu>

      {/* data product items menu */}
      <Menu variant="compact" onOpen={() => setIsDataOpen(true)} onClose={() => setIsDataOpen(false)}>
        <Tooltip label="Linked data products" isDisabled={isDataOpen}>
          <MenuButton
            as={IconButton}
            aria-label={dataProductItems.length > 0 ? 'Linked data products' : 'No linked data products'}
            icon={<CircleStackIcon width="20px" height="20px" />}
            isDisabled={dataProductItems.length === 0}
            variant="link"
            size="sm"
          />
        </Tooltip>
        {dataProductItems.length > 0 && (
          <Portal>
            <MenuList>
              {dataProductItems.map((item) => (
                <MenuItem key={item.id} data-id={item.id} onClick={handleDataProductClick}>
                  {item.label}
                </MenuItem>
              ))}
            </MenuList>
          </Portal>
        )}
      </Menu>

      {/* share menu */}
      <Menu variant="compact" isOpen={isShareOpen} onOpen={onShareOpen} onClose={onShareClose}>
        <MenuButton
          as={IconButton}
          aria-label="share options"
          icon={
            <Tooltip label="Share options" isDisabled={isShareOpen}>
              <ShareIcon width="20px" height="20px" />
            </Tooltip>
          }
          variant="link"
          size="sm"
        />
        <Portal>
          <MenuList>
            <MenuItem onClick={handleCopyAbstractUrl}>Copy URL</MenuItem>
            <CopyMenuItem
              text={citation}
              onCopyComplete={handleCitationCopied}
              label="Copy Citation"
              asHtml={format.asHtml}
              isDisabled={citation === ''}
            />
          </MenuList>
        </Portal>
      </Menu>
    </Flex>
  );
};
