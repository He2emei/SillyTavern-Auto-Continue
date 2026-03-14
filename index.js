/* ============================================================
 *  Auto Continue — SillyTavern Extension
 *  Automatically sends a fixed message N times, waiting for
 *  the LLM reply after each send before continuing.
 * ============================================================ */

import {
    eventSource,
    event_types,
    saveSettingsDebounced,
    is_send_press,
    sendTextareaMessage,
} from '../../../../script.js';
import { extension_settings, renderExtensionTemplateAsync } from '../../../extensions.js';
import { waitUntilCondition } from '../../../utils.js';

const EXT_NAME = 'third-party/auto-continue';
const LOG_PREFIX = '[AutoContinue]';

// ── Default Settings ────────────────────────────────────────
const defaultSettings = {
    message: '继续',
    count: 5,
    delay: 1500, // ms to wait after AI reply before sending next
};

// ── Runtime State ───────────────────────────────────────────
let isRunning = false;
let currentStep = 0;
let totalSteps = 0;
let shouldStop = false;

// ── Helpers ─────────────────────────────────────────────────

/** Small async sleep helper */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Returns a Promise that resolves when the next AI message finishes
 * rendering, or rejects after a timeout.
 */
function waitForAIReply(timeoutMs = 5 * 60 * 1000) {
    return new Promise((resolve, reject) => {
        let settled = false;

        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                eventSource.removeListener(event_types.CHARACTER_MESSAGE_RENDERED, handler);
                reject(new Error('等待 AI 回复超时'));
            }
        }, timeoutMs);

        function handler() {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                resolve();
            }
        }

        eventSource.once(event_types.CHARACTER_MESSAGE_RENDERED, handler);
    });
}

/**
 * Sends a user message using SillyTavern's own sendTextareaMessage().
 * Steps:
 *  1. Wait until is_send_press == false (generation pipeline idle)
 *  2. Set the textarea value
 *  3. Call sendTextareaMessage() which reads the textarea and calls Generate()
 */
async function sendUserMessage(text) {
    // Wait until the generation pipeline is idle
    try {
        await waitUntilCondition(() => !is_send_press, 30000, 100);
    } catch {
        throw new Error('等待发送就绪超时 (is_send_press stuck)');
    }

    // Set textarea value (sendTextareaMessage reads it via jQuery .val())
    const textarea = document.querySelector('#send_textarea');
    if (!textarea) {
        throw new Error('找不到输入框');
    }
    textarea.value = text;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));

    // Use SillyTavern's internal send function
    await sendTextareaMessage();
}

// ── Core Loop ───────────────────────────────────────────────

async function startAutoContinue() {
    if (isRunning) {
        toastr.warning('Auto Continue 已经在运行中', 'Auto Continue');
        return;
    }

    const settings = extension_settings[EXT_NAME];
    const message = (settings.message || '').trim();
    const count = Math.max(1, Number(settings.count) || 1);
    const delay = Math.max(0, Number(settings.delay) || 0);

    if (!message) {
        toastr.error('请先设置要发送的消息', 'Auto Continue');
        return;
    }

    isRunning = true;
    shouldStop = false;
    currentStep = 0;
    totalSteps = count;

    updateUI();

    console.log(`${LOG_PREFIX} 开始：发送 "${message}" × ${count} 次，间隔 ${delay}ms`);

    try {
        for (let i = 0; i < count; i++) {
            if (shouldStop) {
                console.log(`${LOG_PREFIX} 用户中止，已完成 ${i}/${count}`);
                toastr.info(`已在第 ${i}/${count} 轮停止`, 'Auto Continue');
                break;
            }

            currentStep = i + 1;
            updateUI();

            console.log(`${LOG_PREFIX} 第 ${currentStep}/${totalSteps} 轮：发送消息...`);

            // 1. Send the message
            try {
                await sendUserMessage(message);
            } catch (err) {
                console.error(`${LOG_PREFIX} 发送消息出错:`, err);
                toastr.error(`第 ${currentStep} 轮发送失败: ${err.message}`, 'Auto Continue');
                break;
            }

            // 2. Wait for AI reply
            try {
                await waitForAIReply();
            } catch (err) {
                console.error(`${LOG_PREFIX} 等待回复出错:`, err);
                toastr.error(`第 ${currentStep} 轮等待回复失败: ${err.message}`, 'Auto Continue');
                break;
            }

            console.log(`${LOG_PREFIX} 第 ${currentStep}/${totalSteps} 轮：收到回复`);

            // 3. Wait delay before next round (skip after the last one)
            if (i < count - 1 && delay > 0 && !shouldStop) {
                await sleep(delay);
            }
        }

        if (!shouldStop) {
            toastr.success(`已完成 ${count} 轮自动发送`, 'Auto Continue');
        }
    } catch (err) {
        console.error(`${LOG_PREFIX} 运行出错:`, err);
        toastr.error(`运行出错: ${err.message}`, 'Auto Continue');
    } finally {
        isRunning = false;
        shouldStop = false;
        currentStep = 0;
        updateUI();
    }
}

function stopAutoContinue() {
    if (!isRunning) return;
    shouldStop = true;
    console.log(`${LOG_PREFIX} 收到停止指令`);
}

// ── UI ──────────────────────────────────────────────────────

function updateUI() {
    const startBtn = document.getElementById('auto_continue_start');
    const stopBtn = document.getElementById('auto_continue_stop');
    const progressEl = document.getElementById('auto_continue_progress');
    const progressBar = document.getElementById('auto_continue_bar');

    if (startBtn) startBtn.disabled = isRunning;
    if (stopBtn) stopBtn.disabled = !isRunning;

    if (progressEl) {
        if (isRunning) {
            progressEl.textContent = `${currentStep} / ${totalSteps}`;
            progressEl.classList.add('active');
        } else {
            progressEl.textContent = '';
            progressEl.classList.remove('active');
        }
    }

    if (progressBar) {
        const pct = totalSteps > 0 ? (currentStep / totalSteps) * 100 : 0;
        progressBar.style.width = isRunning ? `${pct}%` : '0%';
    }
}

function setupListeners() {
    const settings = extension_settings[EXT_NAME];

    $('#auto_continue_message').off('input').on('input', function () {
        settings.message = $(this).val();
        saveSettingsDebounced();
    });

    $('#auto_continue_count').off('change').on('change', function () {
        settings.count = Math.max(1, Number($(this).val()) || 1);
        $(this).val(settings.count);
        saveSettingsDebounced();
    });

    $('#auto_continue_delay').off('change').on('change', function () {
        settings.delay = Math.max(0, Number($(this).val()) || 0);
        $(this).val(settings.delay);
        saveSettingsDebounced();
    });

    $('#auto_continue_start').off('click').on('click', function () {
        startAutoContinue();
    });

    $('#auto_continue_stop').off('click').on('click', function () {
        stopAutoContinue();
    });
}

function loadSettings() {
    if (!extension_settings[EXT_NAME]) {
        extension_settings[EXT_NAME] = {};
    }

    // Merge defaults
    for (const [key, value] of Object.entries(defaultSettings)) {
        if (extension_settings[EXT_NAME][key] === undefined) {
            extension_settings[EXT_NAME][key] = value;
        }
    }

    // Populate UI from settings
    const settings = extension_settings[EXT_NAME];
    $('#auto_continue_message').val(settings.message);
    $('#auto_continue_count').val(settings.count);
    $('#auto_continue_delay').val(settings.delay);
}

// ── Init (jQuery DOM-ready) ─────────────────────────────────

jQuery(async function () {
    const settingsHtml = await renderExtensionTemplateAsync(EXT_NAME, 'settings');
    $('#extensions_settings2').append(settingsHtml);
    loadSettings();
    setupListeners();
    console.log(`${LOG_PREFIX} 插件已加载`);
});
