import { kFormatNumber } from '@/utils/common/formatters';
import { CheckCircleIcon } from '@chakra-ui/icons';
import { Box, Card, CardBody, CardProps, Flex, Text } from '@chakra-ui/react';
import { useColorModeColors } from '@/lib/useColorModeColors';
import { IExplorerFacet } from './types';

export const RadioCard = ({
  facet,
  recordCount,
  selected,
  onSelect,
  useIcon = false,
  useBackgroundImage = false,
  size = 'lg',
  ...cardProps
}: Omit<CardProps, 'onSelect'> & {
  facet: IExplorerFacet;
  recordCount?: number;
  selected: boolean;
  onSelect: (id: IExplorerFacet['id']) => void;
  useIcon?: boolean;
  size?: 'sm' | 'md' | 'lg';
  useBackgroundImage?: boolean;
}) => {
  const colors = useColorModeColors();

  return (
    <Card
      minW={200}
      minH={14}
      bgImage={useBackgroundImage ? `url('${facet.image}')` : undefined}
      backgroundColor={useBackgroundImage ? undefined : selected ? colors.pill : colors.background}
      bgSize="cover"
      bgPosition="center"
      flex={1}
      cursor="pointer"
      transition="all 0.3s ease-in-out"
      position="relative"
      overflow="hidden"
      boxShadow={selected ? `inset 0 0 0 10px ${colors.highlightBackground}` : undefined}
      _before={{
        content: '""',
        position: 'absolute',
        inset: 0,
        bg: useBackgroundImage ? 'blackAlpha.300' : undefined, // dark overlay
        transition: 'opacity 0.2s ease-in-out',
      }}
      _hover={{
        transform: 'scale(1.05)',
        zIndex: 1,
        boxShadow: selected
          ? `inset 0 0 0 10px ${colors.highlightBackground}, 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)`
          : 'xl',
        _before: { opacity: 0 },
      }}
      tabIndex={0}
      onClick={() => onSelect(facet.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(facet.id);
        }
      }}
      aria-selected={selected}
      {...cardProps}
    >
      <CardBody
        display="flex"
        alignItems="center"
        position="relative"
        zIndex={1}
        color={useBackgroundImage ? 'white' : selected ? colors.pillText : colors.text}
        p={size === 'sm' ? 2 : size === 'md' ? 3 : 4}
      >
        <Flex justifyContent="space-between" alignItems="end" w="100%">
          <Flex direction="column">
            <Flex w="100%" alignItems="center">
              {useIcon && <Box as={facet.icon} boxSize={12} mr={4} flexShrink={0} aria-hidden />}
              <Text fontSize={size} fontWeight="bold">
                {facet.label}
              </Text>
            </Flex>
            {recordCount && (
              <Text fontSize="sm" fontWeight="normal">
                {kFormatNumber(recordCount)} records
              </Text>
            )}
          </Flex>
          {selected && useBackgroundImage && (
            <CheckCircleIcon boxSize={6} color={colors.highlightBackground} aria-hidden />
          )}
        </Flex>
      </CardBody>
    </Card>
  );
};
