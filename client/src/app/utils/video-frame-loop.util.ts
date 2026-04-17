type StopVideoFrameLoop = () => void;
type VideoFrameLoopCallback = () => void;
type VideoFrameRequestCallbackLike = (...args: unknown[]) => void;

interface VideoFrameCallbacks {
    cancelVideoFrameCallback?: (handle: number) => void;
    requestVideoFrameCallback?: (callback: VideoFrameRequestCallbackLike) => number;
}

export function startVideoFrameLoop(video: HTMLVideoElement, callback: VideoFrameLoopCallback): StopVideoFrameLoop {
    const frameCapableVideo = video as HTMLVideoElement & VideoFrameCallbacks;
    let isStopped = false;
    let animationFrameId: number | null = null;
    let videoFrameCallbackId: number | null = null;
    let lastRenderedVideoTime = Number.NaN;

    const renderFrame = () => {
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth <= 0 || video.videoHeight <= 0) {
            return;
        }

        if (!Number.isNaN(lastRenderedVideoTime) && video.currentTime === lastRenderedVideoTime) {
            return;
        }

        lastRenderedVideoTime = video.currentTime;
        callback();
    };

    const scheduleAnimationFrame = () => {
        animationFrameId = requestAnimationFrame(() => {
            if (isStopped) {
                return;
            }

            renderFrame();
            scheduleAnimationFrame();
        });
    };

    const scheduleVideoFrame = () => {
        if (typeof frameCapableVideo.requestVideoFrameCallback !== 'function') {
            scheduleAnimationFrame();
            return;
        }

        videoFrameCallbackId = frameCapableVideo.requestVideoFrameCallback(() => {
            if (isStopped) {
                return;
            }

            renderFrame();
            scheduleVideoFrame();
        });
    };

    renderFrame();
    scheduleVideoFrame();

    return () => {
        isStopped = true;

        if (animationFrameId !== null) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }

        if (videoFrameCallbackId !== null && typeof frameCapableVideo.cancelVideoFrameCallback === 'function') {
            frameCapableVideo.cancelVideoFrameCallback(videoFrameCallbackId);
            videoFrameCallbackId = null;
        }
    };
}
