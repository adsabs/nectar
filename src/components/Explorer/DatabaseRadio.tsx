import { useColorModeColors } from '@/lib/useColorModeColors';
import { Card, CardBody, CardProps, Flex, Text } from '@chakra-ui/react';
import { IExplorerFacet } from './types';
import { CheckCircleIcon } from '@chakra-ui/icons';

export const DatabaseRadio = ({
  key,
  facet,
  isChecked,
  onClick,
  useBackgroundImage,
  ...cardProps
}: Omit<CardProps, 'onClick'> & {
  key: string;
  facet: IExplorerFacet;
  isChecked: boolean;
  useBackgroundImage: boolean;
  onClick: (value: string) => void;
}) => {
  const colors = useColorModeColors();
  return (
    <Card
      key={key}
      cursor="pointer"
      minW={200}
      height={50}
      bgImage={useBackgroundImage ? `url('${facet.image}')` : undefined}
      backgroundColor={useBackgroundImage ? undefined : isChecked ? colors.pill : colors.background}
      bgSize="cover"
      bgPosition="center"
      flex={1}
      transition="all 0.3s ease-in-out"
      position="relative"
      overflow="hidden"
      borderWidth={isChecked && useBackgroundImage ? '5px' : '1px'}
      borderColor={colors.highlightBackground}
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
        boxShadow: 'xl',
        _before: { opacity: 0 }, // Fades out the dark overlay
      }}
      borderRadius="lg"
      fontSize="sm"
      whiteSpace="nowrap"
      _focus={{ boxShadow: 'outline' }}
      onClick={() => onClick(facet.id)}
      display="flex"
      alignItems="center"
      justifyContent="center"
      p={5}
      aria-selected={isChecked}
      {...cardProps}
    >
      <CardBody
        display="flex"
        alignItems="center"
        justifyContent="space-between"
        color={useBackgroundImage ? 'white' : isChecked ? colors.pillText : colors.text}
        position="relative"
        zIndex={1}
        p={2}
        width="100%"
      >
        <Flex direction="column">
          <Text fontSize="md" fontWeight="bold">
            {facet.label}
          </Text>
        </Flex>
        {isChecked && useBackgroundImage && (
          <CheckCircleIcon boxSize={6} color={colors.highlightBackground} aria-hidden />
        )}
      </CardBody>
    </Card>
  );
};
