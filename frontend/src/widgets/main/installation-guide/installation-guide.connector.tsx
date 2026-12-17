import {
    TSubscriptionPageAppConfig,
    TSubscriptionPageButtonConfig,
    TSubscriptionPagePlatformKey
} from '@remnawave/subscription-page-types'
import {
    Box,
    Button,
    ButtonVariant,
    Card,
    Group,
    Image,
    NativeSelect,
    Stack,
    Text,
    Title,
    UnstyledButton
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useClipboard } from '@mantine/hooks'
import { modals } from '@mantine/modals'
import { IconCopy } from '@tabler/icons-react'
import { useState } from 'react'
import { renderSVG } from 'uqr'
import { joinURL } from 'ufo'
import clsx from 'clsx'

import { constructSubscriptionUrl } from '@shared/utils/construct-subscription-url'
import { useSubscription } from '@entities/subscription-info-store'
import { getIconFromLibrary } from '@shared/utils/config-parser'
import { TemplateEngine } from '@shared/utils/template-engine'
import { useAppConfig } from '@entities/app-config-store'
import { createHappLink } from '@shared/utils/happ-link'
import { vibrate } from '@shared/utils/vibrate'
import { useTranslation } from '@shared/hooks'

import { IBlockRendererProps } from './components/blocks/renderer-block.interface'
import classes from './installation-guide.module.css'

export type TBlockVariant = 'accordion' | 'cards' | 'minimal' | 'timeline'

const HAPP_CRYPT5_BUTTON_TYPES = new Set(['HAPP_CRYPT5_LINK', 'happCrypt5Link'])
const SHOW_QR_BUTTON_TYPES = new Set(['SHOW_QR', 'showQr', 'showQRCode'])
const HAPP_CRYPT5_TEMPLATE = '{{HAPP_CRYPT5_LINK}}'
const SHOW_QR_TEMPLATE = '{{SHOW_QR}}'
const INCY_CRYPT1_TEMPLATE = '{{INCY_CRYPT1_LINK}}'
const HAPP_LINK_ERROR_TITLE = {
    en: 'Happ link error',
    ru: 'Ошибка ссылки Happ'
}
const HAPP_LINK_ERROR_MESSAGE = {
    en: 'Failed to create Happ link',
    ru: 'Не удалось создать ссылку Happ'
}

interface IProps {
    BlockRenderer: React.ComponentType<IBlockRendererProps>
    hasPlatformApps: Record<TSubscriptionPagePlatformKey, boolean>
    isMobile: boolean
    platform: TSubscriptionPagePlatformKey | undefined
}

function getButtonType(button: TSubscriptionPageButtonConfig): string {
    return String(button.type)
}

function getButtonLinkTemplate(button: TSubscriptionPageButtonConfig): string | undefined {
    if ('link' in button && typeof button.link === 'string') {
        return button.link
    }

    return undefined
}

export const InstallationGuideConnector = (props: IProps) => {
    const { isMobile, hasPlatformApps, BlockRenderer, platform } = props

    const { t, currentLang, baseTranslations } = useTranslation()

    const { platforms, svgLibrary } = useAppConfig()
    const { copy } = useClipboard({ timeout: 2_000 })
    const subscription = useSubscription()

    const [selectedAppIndex, setSelectedAppIndex] = useState(0)
    const [selectedPlatform, setSelectedPlatform] = useState<TSubscriptionPagePlatformKey>(() => {
        if (platform && hasPlatformApps[platform]) {
            return platform
        }

        const firstAvailable = (
            Object.keys(hasPlatformApps) as TSubscriptionPagePlatformKey[]
        ).find((key) => hasPlatformApps[key])
        return firstAvailable!
    })

    const platformApps = platforms[selectedPlatform]!.apps
    const selectedApp = platformApps[selectedAppIndex] ?? platformApps[0]
    const isIncy = selectedApp?.name.trim().toLowerCase() === 'incy'
    const hasConfiguredQr = selectedApp?.blocks.some((block) =>
        block.buttons?.some((button) =>
            SHOW_QR_BUTTON_TYPES.has(getButtonType(button)) ||
            getButtonLinkTemplate(button) === SHOW_QR_TEMPLATE
        )
    )

    const availablePlatforms = (
        Object.entries(hasPlatformApps) as [TSubscriptionPagePlatformKey, boolean][]
    )
        .filter(([_, hasApps]) => hasApps)
        .map(([platform]) => {
            const platformConfig = platforms[platform]!
            return {
                value: platform,
                label: t(platformConfig.displayName),
                icon: getIconFromLibrary(platformConfig.svgIconKey, svgLibrary)
            }
        })

    const subscriptionUrl = constructSubscriptionUrl(
        window.location.href,
        subscription.user.shortUuid
    )
    const happCrypt5ApiUrl = joinURL(subscriptionUrl, 'happ-crypt5')

    const formatButtonUrl = (button: TSubscriptionPageButtonConfig, linkTemplate?: string) => {
        const template = linkTemplate ?? getButtonLinkTemplate(button) ?? subscriptionUrl

        return TemplateEngine.formatWithMetaInfo(template, {
            username: subscription.user.username,
            subscriptionUrl
        })
    }

    const resolveButtonUrl = async (button: TSubscriptionPageButtonConfig) => {
        const buttonType = getButtonType(button)
        const linkTemplate = getButtonLinkTemplate(button) ?? subscriptionUrl

        if (linkTemplate.includes(HAPP_CRYPT5_TEMPLATE)) {
            const happLink = await createHappLink(happCrypt5ApiUrl, subscriptionUrl)
            return formatButtonUrl(button, linkTemplate.replaceAll(HAPP_CRYPT5_TEMPLATE, happLink))
        }

        const formattedUrl = formatButtonUrl(button, linkTemplate)

        if (HAPP_CRYPT5_BUTTON_TYPES.has(buttonType)) {
            return await createHappLink(happCrypt5ApiUrl, formattedUrl)
        }

        return formattedUrl
    }

    const showHappLinkError = (error: unknown) => {
        notifications.show({
            title: t(HAPP_LINK_ERROR_TITLE),
            message: error instanceof Error ? error.message : t(HAPP_LINK_ERROR_MESSAGE),
            color: 'red'
        })
    }

    const openQrModal = async () => {
        let qrLink: string

        try {
            qrLink = isIncy
                ? TemplateEngine.formatWithMetaInfo(INCY_CRYPT1_TEMPLATE, {
                    username: subscription.user.username,
                    subscriptionUrl
                })
                : await createHappLink(happCrypt5ApiUrl, subscriptionUrl)
        } catch (error) {
            if (isIncy) {
                notifications.show({
                    title: 'INCY',
                    message: error instanceof Error ? error.message : 'INCY link error',
                    color: 'red'
                })
            } else {
                showHappLinkError(error)
            }
            return
        }

        const qrCode = renderSVG(qrLink, {
            whiteColor: '#FFFFFF',
            blackColor: '#000000'
        })

        modals.open({
            centered: true,
            title: t(baseTranslations.getLink),
            children: (
                <Stack align="center">
                    <Image
                        src={`data:image/svg+xml;utf8,${encodeURIComponent(qrCode)}`}
                        style={{ borderRadius: 'var(--mantine-radius-md)', backgroundColor: '#FFFFFF', padding: 12 }}
                    />
                    <Text c="white" fw={600} size="lg" ta="center">
                        {t(baseTranslations.scanQrCode)}
                    </Text>
                    <Text c="dimmed" size="sm" ta="center">
                        Простое добавление ключа на другое устройство. Есть и другой вариант: скопируйте ссылку ниже и вставьте в клиент.
                    </Text>
                    <Button
                        fullWidth
                        leftSection={<IconCopy />}
                        onClick={() => {
                            copy(qrLink)
                            notifications.show({
                                title: t(baseTranslations.linkCopied),
                                message: t(baseTranslations.linkCopiedToClipboard),
                                color: 'cyan'
                            })
                        }}
                        radius="md"
                        variant="light"
                    >
                        {t(baseTranslations.copyLink)}
                    </Button>
                </Stack>
            )
        })
    }

    const handleButtonClick = async (button: TSubscriptionPageButtonConfig) => {
        const buttonType = getButtonType(button)
        const linkTemplate = getButtonLinkTemplate(button)
        let formattedUrl: string | undefined

        // Keep INCY deep-link navigation inside the original user gesture (iOS/Safari).
        if (buttonType === 'subscriptionLink' && linkTemplate?.includes(INCY_CRYPT1_TEMPLATE)) {
            try {
                window.location.href = formatButtonUrl(button)
            } catch (error) {
                notifications.show({
                    title: 'INCY',
                    message: error instanceof Error ? error.message : 'INCY link error',
                    color: 'red'
                })
            }
            return
        }

        if (SHOW_QR_BUTTON_TYPES.has(buttonType) || linkTemplate === SHOW_QR_TEMPLATE) {
            await openQrModal()
            return
        }

        try {
            if (
                buttonType === 'subscriptionLink' ||
                buttonType === 'copyButton' ||
                HAPP_CRYPT5_BUTTON_TYPES.has(buttonType)
            ) {
                formattedUrl = await resolveButtonUrl(button)
            }
        } catch (error) {
            showHappLinkError(error)
            return
        }

        switch (buttonType) {
            case 'copyButton': {
                if (!formattedUrl) return

                copy(formattedUrl)
                notifications.show({
                    title: t(baseTranslations.linkCopied),
                    message: t(baseTranslations.linkCopiedToClipboard),
                    color: 'cyan'
                })
                break
            }
            case 'external': {
                window.open(getButtonLinkTemplate(button), '_blank')
                break
            }
            case 'subscriptionLink': {
                if (!formattedUrl) return

                window.open(formattedUrl, '_blank')
                break
            }
            default: {
                if (!HAPP_CRYPT5_BUTTON_TYPES.has(buttonType) || !formattedUrl) break

                window.open(formattedUrl, '_blank')
                break
            }
        }
    }

    const renderBlockButtons = (
        buttons: TSubscriptionPageButtonConfig[],
        variant: ButtonVariant
    ) => {
        if (buttons.length === 0) return null

        return (
            <Group gap="xs" wrap="wrap">
                {buttons.map((button, index) => (
                    <Button
                        key={index}
                        leftSection={
                            <span
                                dangerouslySetInnerHTML={{
                                    __html: getIconFromLibrary(button.svgIconKey, svgLibrary)
                                }}
                                style={{ display: 'flex', alignItems: 'center' }}
                            />
                        }
                        onClick={() => handleButtonClick(button)}
                        radius="md"
                        variant={variant}
                    >
                        {t(button.text)}
                    </Button>
                ))}
                {isIncy && !hasConfiguredQr && buttons.some((button) =>
                    getButtonLinkTemplate(button)?.includes(INCY_CRYPT1_TEMPLATE)
                ) && (
                    <Button onClick={openQrModal} radius="md" variant={variant}>
                        {currentLang === 'ru' ? 'QR-код INCY' : 'INCY QR'}
                    </Button>
                )}
            </Group>
        )
    }

    const getIcon = (iconKey: string) => getIconFromLibrary(iconKey, svgLibrary)

    return (
        <Card p={{ base: 'sm', xs: 'md', sm: 'lg', md: 'xl' }} radius="lg">
            <Stack gap="md">
                <Group gap="sm" justify="space-between">
                    <Title c="white" fw={600} order={4}>
                        {t(baseTranslations.installationGuideHeader)}
                    </Title>

                    {availablePlatforms.length > 1 && (
                        <NativeSelect
                            data={availablePlatforms.map((opt) => ({
                                value: opt.value,
                                label: opt.label
                            }))}
                            leftSection={
                                <span
                                    dangerouslySetInnerHTML={{
                                        __html: availablePlatforms.find(
                                            (opt) => opt.value === selectedPlatform
                                        )!.icon
                                    }}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        width: 20,
                                        height: 20
                                    }}
                                />
                            }
                            onChange={(event) => {
                                vibrate([80])
                                const value = event.target
                                    .value as unknown as TSubscriptionPagePlatformKey
                                setSelectedPlatform(value)
                                setSelectedAppIndex(0)
                            }}
                            radius="md"
                            size="sm"
                            value={selectedPlatform}
                            w={150}
                        />
                    )}
                </Group>

                {platformApps.length > 0 && (
                    <Box>
                        <div className={classes.appsGrid}>
                            {platformApps.map((app: TSubscriptionPageAppConfig, index: number) => {
                                const isActive = index === selectedAppIndex
                                const hasIcon = Boolean(app.svgIconKey)

                                return (
                                    <UnstyledButton
                                        className={clsx(
                                            classes.appButton,
                                            isActive && classes.appButtonActive,
                                            app.featured && classes.appButtonFeatured
                                        )}
                                        key={app.name}
                                        onClick={() => {
                                            vibrate('toggle')
                                            setSelectedAppIndex(index)
                                        }}
                                    >
                                        {app.featured && <span className={classes.featuredBadge} />}
                                        {hasIcon && (
                                            <span
                                                className={clsx(
                                                    classes.bgIcon,
                                                    isActive && classes.bgIconActive
                                                )}
                                                dangerouslySetInnerHTML={{
                                                    __html: getIconFromLibrary(
                                                        app.svgIconKey!,
                                                        svgLibrary
                                                    )
                                                }}
                                            />
                                        )}
                                        <span className={classes.appName}>{app.name}</span>
                                    </UnstyledButton>
                                )
                            })}
                        </div>

                        {selectedApp && (
                            <BlockRenderer
                                blocks={selectedApp.blocks}
                                currentLang={currentLang}
                                getIconFromLibrary={getIcon}
                                isMobile={isMobile}
                                renderBlockButtons={renderBlockButtons}
                                svgLibrary={svgLibrary}
                            />
                        )}
                    </Box>
                )}
            </Stack>
        </Card>
    )
}
