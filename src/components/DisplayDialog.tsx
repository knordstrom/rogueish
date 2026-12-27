import type {
  DisplayPreferences,
  MotionPreference,
  TextSizePreference,
} from "../platform/displayPreferences";
import { useDialogFocus } from "../ui/useDialogFocus";

type DisplayDialogProps = {
  preferences: DisplayPreferences;
  reducedMotion: boolean;
  systemPrefersReducedMotion: boolean;
  onChangeTextSize: (textSize: TextSizePreference) => void;
  onChangeMotion: (motion: MotionPreference) => void;
  onClose: () => void;
};

const TEXT_SIZE_OPTIONS: ReadonlyArray<{ value: TextSizePreference; label: string }> = [
  { value: "normal", label: "Normal (default)" },
  { value: "large", label: "Large" },
  { value: "larger", label: "Larger" },
];

const MOTION_OPTIONS: ReadonlyArray<{ value: MotionPreference; label: string }> = [
  { value: "system", label: "System (default)" },
  { value: "reduced", label: "Reduced" },
  { value: "full", label: "Full" },
];

function motionStatus(
  motion: MotionPreference,
  reducedMotion: boolean,
  systemPrefersReducedMotion: boolean,
): string {
  if (motion === "system") {
    return `Following your browser. Reduced motion is ${
      systemPrefersReducedMotion ? "on" : "off"
    } in this browser.`;
  }

  return reducedMotion ? "Reduced motion is on." : "Reduced motion is off.";
}

export function DisplayDialog({
  preferences,
  reducedMotion,
  systemPrefersReducedMotion,
  onChangeTextSize,
  onChangeMotion,
  onClose,
}: DisplayDialogProps) {
  const dialogRef = useDialogFocus<HTMLDivElement>({
    initialFocusSelector: 'input[name="display-text-size"]:checked',
    onEscape: onClose,
  });

  return (
    <div
      ref={dialogRef}
      className="overlay display-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="display-title"
      aria-describedby="display-description"
      tabIndex={-1}
      data-testid="display-dialog"
    >
      <div className="overlay-panel display-panel">
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">Accessibility</p>
            <h2 id="display-title">Display settings</h2>
            <p id="display-description" className="overlay-copy">
              Adjust text size and reduced motion for this browser. These preferences are stored
              locally and do not change your character, run, or saves. Press Escape or Close to
              return to the previous screen.
            </p>
          </div>
          <button type="button" className="overlay-close" onClick={onClose}>
            Close
          </button>
        </header>

        <fieldset className="preference-group" aria-describedby="display-text-size-help">
          <legend>Text size</legend>
          <p id="display-text-size-help">
            Scales interface text in the top bar, panels, dialogs, and controls. Normal is the
            default and Larger is the maximum. Map glyphs and their spacing on the map canvas keep
            their current size.
          </p>
          <div className="preference-options">
            {TEXT_SIZE_OPTIONS.map((option) => (
              <label key={option.value} className="preference-option">
                <input
                  type="radio"
                  name="display-text-size"
                  value={option.value}
                  checked={preferences.textSize === option.value}
                  aria-describedby="display-text-size-help"
                  onChange={() => onChangeTextSize(option.value)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="preference-group" aria-describedby="display-motion-help">
          <legend>Reduced motion</legend>
          <p id="display-motion-help">
            System follows your browser&apos;s reduced-motion setting. Reduced makes the map camera
            jump to your character instead of easing and stops interface transitions and animations.
            Full uses camera easing and allows interface motion.
          </p>
          <div className="preference-options">
            {MOTION_OPTIONS.map((option) => (
              <label key={option.value} className="preference-option">
                <input
                  type="radio"
                  name="display-motion"
                  value={option.value}
                  checked={preferences.motion === option.value}
                  aria-describedby="display-motion-help"
                  onChange={() => onChangeMotion(option.value)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
          <p className="preference-status" role="status" data-testid="motion-status">
            {motionStatus(preferences.motion, reducedMotion, systemPrefersReducedMotion)}
          </p>
        </fieldset>
      </div>
    </div>
  );
}
