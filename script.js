document.addEventListener('DOMContentLoaded', () => {
    const startBtn = document.getElementById('start-btn');
    const stopBtn = document.getElementById('stop-btn');
    const restartBtn = document.getElementById('restart-btn');
    const muteToggleBtn = document.getElementById('mute-toggle-btn');
    
    const startScreen = document.getElementById('start-screen');
    const exerciseScreen = document.getElementById('exercise-screen');
    const endScreen = document.getElementById('end-screen');
    
    const breathingCircle = document.getElementById('breathing-circle');
    const instruction = document.getElementById('instruction');
    const progressFill = document.getElementById('progress-fill');
    
    const moodBtns = document.querySelectorAll('.mood-btn');
    const durationBtns = document.querySelectorAll('.duration-btn');
    const soundBtns = document.querySelectorAll('.sound-btn');
    const endMoodBtns = document.querySelectorAll('.end-mood-btn');

    let isRunning = false;
    let cycleTimeout;
    
    let totalDuration = 0;
    let startTime = 0;
    
    let selectedDuration = 3; 
    
    let activeMoodBtn = document.querySelector('.mood-btn.active');
    let startTension = parseFloat(activeMoodBtn ? activeMoodBtn.dataset.val : 0.5);
    let tension = startTension;

    let soundMode = 'ocean'; 
    let previousSoundMode = 'ocean';
    let isGloballyMuted = false;
    let currentPhase = 'idle';

    // Dark Colors interpolation parameters for the circle ONLY
    const colorTenseHSL = { h: 260, s: 40, l: 65 };  
    const colorCalmHSL = { h: 170, s: 40, l: 65 };   

    function updateColors(currentTension) {
        const h = colorCalmHSL.h + currentTension * (colorTenseHSL.h - colorCalmHSL.h);
        const s = colorCalmHSL.s + currentTension * (colorTenseHSL.s - colorCalmHSL.s);
        const l = colorCalmHSL.l + currentTension * (colorTenseHSL.l - colorCalmHSL.l);
        document.documentElement.style.setProperty('--circle-color', `hsl(${h.toFixed(3)}, ${s.toFixed(3)}%, ${l.toFixed(3)}%)`);
    }

    updateColors(tension);

    moodBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            moodBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            tension = parseFloat(btn.dataset.val);
            startTension = tension;
            if (!isRunning) updateColors(tension);
        });
    });

    durationBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            durationBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedDuration = parseInt(btn.dataset.val);
        });
    });

    soundBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            soundBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            if (btn.dataset.val === 'mute') {
                isGloballyMuted = true;
                soundMode = 'mute';
            } else {
                isGloballyMuted = false;
                soundMode = btn.dataset.val;
                previousSoundMode = soundMode;
            }
            updateMuteIcon();
            
            if (isRunning) {
                switchAudioSource();
                updateAudioState(currentPhase);
            }
        });
    });

    endMoodBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            endMoodBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    // --- HTML5 Audio Elements Setup (avoiding fetch/CORS issues) ---
    const oceanAudio = new Audio('ocean.mp3');
    oceanAudio.loop = true;
    const purrAudio = new Audio('purr.mp3');
    purrAudio.loop = true;

    // Fading logic for HTML Audio
    let fadeIntervals = { ocean: null, purr: null };

    function fadeAudio(audioEl, name, targetVolume, durationMs) {
        if (!audioEl) return;
        
        clearInterval(fadeIntervals[name]);
        
        if (isGloballyMuted || soundMode !== name) {
            targetVolume = 0;
        }

        const startVolume = audioEl.volume;
        const startTime = Date.now();

        if (targetVolume > 0 && audioEl.paused) {
            audioEl.play().catch(e => console.log("Autoplay prevented", e));
        }

        fadeIntervals[name] = setInterval(() => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / durationMs, 1.0);
            
            // Linear interpolation for volume
            audioEl.volume = startVolume + (targetVolume - startVolume) * progress;

            if (progress >= 1.0) {
                clearInterval(fadeIntervals[name]);
                if (targetVolume === 0) {
                    audioEl.pause();
                }
            }
        }, 16); // ~60fps
    }

    function switchAudioSource() {
        if (soundMode === 'mute') {
            fadeAudio(oceanAudio, 'ocean', 0, 500);
            fadeAudio(purrAudio, 'purr', 0, 500);
            return;
        }

        if (soundMode === 'ocean') {
            fadeAudio(purrAudio, 'purr', 0, 500);
            // Ocean will be faded up by updateAudioState
        } else if (soundMode === 'purr') {
            fadeAudio(oceanAudio, 'ocean', 0, 500);
            // Purr will be faded up by updateAudioState
        }
    }

    function updateMuteIcon() {
        const iconUnmuted = document.getElementById('icon-unmuted');
        const iconMuted = document.getElementById('icon-muted');
        if (isGloballyMuted) {
            iconUnmuted.style.display = 'none';
            iconMuted.style.display = 'block';
            fadeAudio(oceanAudio, 'ocean', 0, 100);
            fadeAudio(purrAudio, 'purr', 0, 100);
        } else {
            iconUnmuted.style.display = 'block';
            iconMuted.style.display = 'none';
            if (isRunning) {
                updateAudioState(currentPhase);
            }
        }
    }

    function toggleMute() {
        isGloballyMuted = !isGloballyMuted;
        
        soundBtns.forEach(b => b.classList.remove('active'));
        if (isGloballyMuted) {
            soundMode = 'mute';
            document.querySelector('.sound-btn[data-val="mute"]').classList.add('active');
        } else {
            soundMode = previousSoundMode; 
            document.querySelector(`.sound-btn[data-val="${soundMode}"]`).classList.add('active');
        }
        
        updateMuteIcon();
        
        if (isRunning) {
            switchAudioSource();
            updateAudioState(currentPhase);
        }
    }

    function updateAudioState(phase) {
        if (isGloballyMuted) return;

        let currentTension = startTension * (1.0 - (Date.now() - startTime) / totalDuration);
        if (currentTension < 0) currentTension = 0;

        if (phase === 'stop') {
            fadeAudio(oceanAudio, 'ocean', 0, 1000);
            fadeAudio(purrAudio, 'purr', 0, 1000);
            return;
        }

        if (phase === 'preparing') {
            if (soundMode === 'ocean') {
                fadeAudio(oceanAudio, 'ocean', 0.2, 500);
            } else if (soundMode === 'purr') {
                fadeAudio(purrAudio, 'purr', 0.2, 500);
            }
        } else if (phase === 'inhale') {
            if (soundMode === 'ocean') {
                const targetVol = Math.min(1.0, 0.4 + (currentTension * 0.6));
                fadeAudio(oceanAudio, 'ocean', targetVol, 2000);
            } else if (soundMode === 'purr') {
                const targetVol = Math.min(1.0, 0.5 + (currentTension * 0.5));
                fadeAudio(purrAudio, 'purr', targetVol, 2000);
            }
        } else if (phase === 'exhale') {
            if (soundMode === 'ocean') {
                fadeAudio(oceanAudio, 'ocean', 0.1, 3000);
            } else if (soundMode === 'purr') {
                fadeAudio(purrAudio, 'purr', 0.15, 3000);
            }
        }
    }

    // --- UI Logic ---
    startBtn.addEventListener('click', startExercise);
    stopBtn.addEventListener('click', () => endExercise(true));
    restartBtn.addEventListener('click', resetToStart);
    muteToggleBtn.addEventListener('click', toggleMute);

    function switchScreen(from, to) {
        from.classList.remove('active');
        to.classList.add('active');
    }

    function renderLoop() {
        if (isRunning) {
            let elapsed = Date.now() - startTime;
            let progress = Math.min(elapsed / totalDuration, 1.0);

            progressFill.style.width = (progress * 100) + '%';
            
            let currentTension = startTension * (1.0 - progress);
            updateColors(currentTension);
            
            if (progress >= 1.0) {
                endExercise();
            } else {
                requestAnimationFrame(renderLoop);
            }
        }
    }

    function setInstruction(text) {
        if (!isRunning) return;
        instruction.style.opacity = '0';
        setTimeout(() => {
            if (!isRunning) return;
            instruction.textContent = text;
            instruction.style.opacity = '1';
        }, 500); 
    }

    function startExercise() {
        totalDuration = selectedDuration * 60 * 1000;
        
        switchScreen(startScreen, exerciseScreen);
        progressFill.style.width = '0%';
        breathingCircle.className = ''; 

        if (soundMode !== 'mute') {
            switchAudioSource();
        }
        
        startTime = Date.now();
        isRunning = true;
        currentPhase = 'preparing';
        
        updateAudioState(currentPhase);
        
        instruction.textContent = 'Even landen...';
        instruction.style.opacity = '1';

        cycleTimeout = setTimeout(() => {
            if (!isRunning) return;
            breathCycle();
        }, 3000);
        
        requestAnimationFrame(renderLoop);
    }

    function breathCycle() {
        if (!isRunning) return;

        // INHALE
        currentPhase = 'inhale';
        breathingCircle.className = '';
        void breathingCircle.offsetWidth; 
        breathingCircle.className = 'inhale';
        
        setInstruction("Adem in...");
        updateAudioState(currentPhase);

        cycleTimeout = setTimeout(() => {
            if (!isRunning) return;

            // EXHALE
            currentPhase = 'exhale';
            breathingCircle.className = '';
            void breathingCircle.offsetWidth; 
            breathingCircle.className = 'exhale';
            
            setInstruction("Adem uit...");
            updateAudioState(currentPhase);

            cycleTimeout = setTimeout(breathCycle, 6000);
        }, 4000); 
    }

    function endExercise(premature = false) {
        isRunning = false;
        currentPhase = 'stop';
        clearTimeout(cycleTimeout);
        
        breathingCircle.className = '';
        instruction.style.opacity = '0';
        
        updateAudioState(currentPhase);
        
        if (premature) {
            switchScreen(exerciseScreen, startScreen);
            progressFill.style.width = '0%';
            updateColors(startTension);
        } else {
            endMoodBtns.forEach(b => b.classList.remove('active'));
            switchScreen(exerciseScreen, endScreen);
        }
    }

    function resetToStart() {
        switchScreen(endScreen, startScreen);
        progressFill.style.width = '0%';
        updateColors(startTension);
    }
});