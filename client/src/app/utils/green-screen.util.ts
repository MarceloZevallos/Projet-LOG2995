const RGBA_CHANNEL_COUNT = 4;
const ALPHA_CHANNEL_OFFSET = 3;
const RGB_CHANNEL_COUNT = 3;
const CHANNEL_MAX_VALUE = 255;
const GREEN_SCREEN_THRESHOLD = 150;
const GREEN_SCREEN_ADVANTAGE = 42;
const GREEN_EDGE_THRESHOLD = 132;
const GREEN_EDGE_ADVANTAGE = 24;
const GREEN_SCREEN_MIN_BRIGHTNESS = 80;
const GREEN_EDGE_MIN_BRIGHTNESS = 90;
const GREEN_RED_RATIO = 1.18;
const GREEN_BLUE_RATIO = 1.18;
const GENTLE_GREEN_SCREEN_THRESHOLD = 185;
const GENTLE_GREEN_SCREEN_ADVANTAGE = 95;
const GENTLE_GREEN_RED_RATIO = 1.28;
const GENTLE_GREEN_BLUE_RATIO = 1.28;
const GENTLE_GREEN_SECONDARY_CHANNEL_MAX = 190;
const GREEN_EDGE_RED_RATIO = 1.05;
const GREEN_EDGE_BLUE_RATIO = 1.05;
const GREEN_SECONDARY_CHANNEL_MAX = 210;
const GREEN_EDGE_SECONDARY_CHANNEL_MAX = 225;
const GREEN_EDGE_ALPHA_MULTIPLIER = 3;
const GREEN_SPILL_REDUCTION_FACTOR = 0.82;
const GREEN_SPILL_RED_RECOVERY_FACTOR = 0.16;
const GREEN_SPILL_BLUE_RECOVERY_FACTOR = 0.08;
const GREEN_EDGE_STRENGTH_DIVISOR = 80;
const GENTLE_GREEN_EDGE_THRESHOLD = 150;
const GENTLE_GREEN_EDGE_ADVANTAGE = 80;
const GENTLE_GREEN_EDGE_RED_RATIO = 1.18;
const GENTLE_GREEN_EDGE_BLUE_RATIO = 1.18;
const GENTLE_GREEN_EDGE_SECONDARY_CHANNEL_MAX = 205;
const GENTLE_GREEN_EDGE_ALPHA_MULTIPLIER = 2;
const GENTLE_GREEN_SPILL_REDUCTION_FACTOR = 0.7;
const GENTLE_GREEN_SPILL_RED_RECOVERY_FACTOR = 0.1;
const GENTLE_GREEN_SPILL_BLUE_RECOVERY_FACTOR = 0.05;

interface GreenScreenMaskOptions {
    preserveForegroundGreens?: boolean;
}

interface GreenEdgeProfile {
    alphaMultiplier: number;
    blueRatio: number;
    redRatio: number;
    secondaryChannelMax: number;
    spillBlueRecoveryFactor: number;
    spillReductionFactor: number;
    spillRedRecoveryFactor: number;
    threshold: number;
    advantage: number;
}

interface GreenScreenProfile {
    advantage: number;
    blueRatio: number;
    redRatio: number;
    secondaryChannelMax: number;
    threshold: number;
}

interface GreenPixelMetrics {
    blue: number;
    brightness: number;
    green: number;
    greenAdvantage: number;
    greenBias: number;
    red: number;
}

export function applyGreenScreenMask(
    context: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    options: GreenScreenMaskOptions = {},
): void {
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = frame.data;
    const strongProfile = resolveGreenScreenProfile(options);
    const edgeProfile = resolveGreenEdgeProfile(options);

    for (let index = 0; index < pixels.length; index += RGBA_CHANNEL_COUNT) {
        const red = pixels[index];
        const green = pixels[index + 1];
        const blue = pixels[index + 2];
        const alphaIndex = index + ALPHA_CHANNEL_OFFSET;

        const maxOtherChannel = Math.max(red, blue);
        const averageOtherChannels = (red + blue) / 2;
        const brightness = (red + green + blue) / RGB_CHANNEL_COUNT;
        const greenAdvantage = green - maxOtherChannel;
        const greenBias = green - averageOtherChannels;

        const metrics: GreenPixelMetrics = {
            blue,
            brightness,
            green,
            greenAdvantage,
            greenBias,
            red,
        };

        if (isStrongGreenPixel(metrics, strongProfile)) {
            pixels[alphaIndex] = 0;
            continue;
        }

        if (!isGreenEdgePixel(metrics, edgeProfile)) {
            continue;
        }

        const edgeStrength = Math.min(1, Math.max(0, (greenBias - edgeProfile.advantage) / GREEN_EDGE_STRENGTH_DIVISOR));
        pixels[alphaIndex] = Math.max(0, Math.round(pixels[alphaIndex] - greenBias * edgeProfile.alphaMultiplier * edgeStrength));
        pixels[index] = Math.min(CHANNEL_MAX_VALUE, Math.round(red + greenBias * edgeProfile.spillRedRecoveryFactor * edgeStrength));
        pixels[index + 1] = Math.max(
            Math.round(averageOtherChannels),
            Math.round(green - greenBias * edgeProfile.spillReductionFactor * edgeStrength),
        );
        pixels[index + 2] = Math.min(CHANNEL_MAX_VALUE, Math.round(blue + greenBias * edgeProfile.spillBlueRecoveryFactor * edgeStrength));
    }

    context.putImageData(frame, 0, 0);
}

function isStrongGreenPixel(metrics: GreenPixelMetrics, profile: GreenScreenProfile): boolean {
    return metrics.green >= profile.threshold
        && metrics.brightness >= GREEN_SCREEN_MIN_BRIGHTNESS
        && metrics.greenAdvantage >= profile.advantage
        && metrics.greenBias >= profile.advantage
        && metrics.green >= metrics.red * profile.redRatio
        && metrics.green >= metrics.blue * profile.blueRatio
        && metrics.red <= profile.secondaryChannelMax
        && metrics.blue <= profile.secondaryChannelMax;
}

function isGreenEdgePixel(metrics: GreenPixelMetrics, profile: GreenEdgeProfile): boolean {
    return metrics.green >= profile.threshold
        && metrics.brightness >= GREEN_EDGE_MIN_BRIGHTNESS
        && metrics.greenAdvantage >= profile.advantage
        && metrics.greenBias >= profile.advantage
        && metrics.green >= metrics.red * profile.redRatio
        && metrics.green >= metrics.blue * profile.blueRatio
        && metrics.red <= profile.secondaryChannelMax
        && metrics.blue <= profile.secondaryChannelMax;
}

function resolveGreenEdgeProfile(options: GreenScreenMaskOptions): GreenEdgeProfile {
    if (options.preserveForegroundGreens) {
        return {
            advantage: GENTLE_GREEN_EDGE_ADVANTAGE,
            alphaMultiplier: GENTLE_GREEN_EDGE_ALPHA_MULTIPLIER,
            blueRatio: GENTLE_GREEN_EDGE_BLUE_RATIO,
            redRatio: GENTLE_GREEN_EDGE_RED_RATIO,
            secondaryChannelMax: GENTLE_GREEN_EDGE_SECONDARY_CHANNEL_MAX,
            spillBlueRecoveryFactor: GENTLE_GREEN_SPILL_BLUE_RECOVERY_FACTOR,
            spillReductionFactor: GENTLE_GREEN_SPILL_REDUCTION_FACTOR,
            spillRedRecoveryFactor: GENTLE_GREEN_SPILL_RED_RECOVERY_FACTOR,
            threshold: GENTLE_GREEN_EDGE_THRESHOLD,
        };
    }

    return {
        advantage: GREEN_EDGE_ADVANTAGE,
        alphaMultiplier: GREEN_EDGE_ALPHA_MULTIPLIER,
        blueRatio: GREEN_EDGE_BLUE_RATIO,
        redRatio: GREEN_EDGE_RED_RATIO,
        secondaryChannelMax: GREEN_EDGE_SECONDARY_CHANNEL_MAX,
        spillBlueRecoveryFactor: GREEN_SPILL_BLUE_RECOVERY_FACTOR,
        spillReductionFactor: GREEN_SPILL_REDUCTION_FACTOR,
        spillRedRecoveryFactor: GREEN_SPILL_RED_RECOVERY_FACTOR,
        threshold: GREEN_EDGE_THRESHOLD,
    };
}

function resolveGreenScreenProfile(options: GreenScreenMaskOptions): GreenScreenProfile {
    if (options.preserveForegroundGreens) {
        return {
            advantage: GENTLE_GREEN_SCREEN_ADVANTAGE,
            blueRatio: GENTLE_GREEN_BLUE_RATIO,
            redRatio: GENTLE_GREEN_RED_RATIO,
            secondaryChannelMax: GENTLE_GREEN_SECONDARY_CHANNEL_MAX,
            threshold: GENTLE_GREEN_SCREEN_THRESHOLD,
        };
    }

    return {
        advantage: GREEN_SCREEN_ADVANTAGE,
        blueRatio: GREEN_BLUE_RATIO,
        redRatio: GREEN_RED_RATIO,
        secondaryChannelMax: GREEN_SECONDARY_CHANNEL_MAX,
        threshold: GREEN_SCREEN_THRESHOLD,
    };
}
