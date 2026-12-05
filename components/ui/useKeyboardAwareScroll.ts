import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StatusBar,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Room kept visible under the focused field, so the button that usually
 * follows it (Log In, Continue, Save…) is above the keyboard too.
 */
const ROOM_BELOW_FIELD = 120;
/** Gap kept between the content and the keyboard / the top of the list. */
const MARGIN = 12;

type Box = { y: number; height: number };

const measure = (node: any): Promise<Box | null> =>
  new Promise((resolve) => {
    if (!node?.measureInWindow) return resolve(null);
    node.measureInWindow((_x: number, y: number, _w: number, height: number) =>
      resolve(height ? { y, height } : null),
    );
  });

/**
 * Android only: keeps the focused text field, and the button under it, above
 * the keyboard inside a ScrollView.
 *
 * KeyboardAvoidingView can't do this reliably on Android: the keyboard's top
 * edge is reported in screen coordinates while views measure against the app
 * window, which may or may not start under the status bar (edge-to-edge or
 * not), and nothing scrolls the focused field into view. Here the keyboard
 * edge is converted into window coordinates, the list gets bottom padding the
 * size of the keyboard so it can scroll far enough, and it scrolls whenever a
 * field gains focus while the keyboard is up.
 *
 * Returns `enabled: false` on iOS, where KeyboardAvoidingView works.
 */
export function useKeyboardAwareScroll() {
  const enabled = Platform.OS === 'android';
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const keyboardTop = useRef<number | null>(null); // in window coordinates
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Where the window starts on screen: under the status bar unless the app
  // draws behind it (then the safe-area top inset covers the status bar).
  const insetTop = useRef(0);
  insetTop.current = insets.top;

  const reveal = useCallback(async () => {
    const top = keyboardTop.current;
    const input = TextInput.State.currentlyFocusedInput();
    if (top == null || !input || !scrollRef.current) return;

    const [field, list] = await Promise.all([measure(input), measure(scrollRef.current)]);
    if (!field || !list) return;

    const fieldBottom = field.y + field.height;
    // Bring the field plus some room below it above the keyboard…
    let delta = fieldBottom + ROOM_BELOW_FIELD - (top - MARGIN);
    // …but never push the field itself out of the top of the list…
    delta = Math.min(delta, field.y - (list.y + MARGIN));
    // …and at least make sure the field itself clears the keyboard.
    delta = Math.max(delta, fieldBottom - (top - MARGIN));
    if (delta <= 0) return;

    scrollRef.current.scrollTo({ y: scrollY.current + delta, animated: true });
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let watch: ReturnType<typeof setInterval> | undefined;
    let lastInput: unknown = null;

    const onShow = (e: KeyboardEvent) => {
      const statusBar = StatusBar.currentHeight ?? 0;
      const windowOffset = Math.max(0, statusBar - insetTop.current);
      keyboardTop.current = e.endCoordinates.screenY - windowOffset;
      setKeyboardHeight(e.endCoordinates.height);

      // Wait a frame for the extra padding to lay out, then scroll.
      lastInput = TextInput.State.currentlyFocusedInput();
      setTimeout(reveal, 50);

      // Moving to another field doesn't re-fire keyboard events, so watch
      // for focus changes while the keyboard is open.
      clearInterval(watch);
      watch = setInterval(() => {
        const current = TextInput.State.currentlyFocusedInput();
        if (current && current !== lastInput) {
          lastInput = current;
          reveal();
        }
      }, 250);
    };

    const onHide = () => {
      keyboardTop.current = null;
      clearInterval(watch);
      setKeyboardHeight(0);
    };

    const subs = [
      Keyboard.addListener('keyboardDidShow', onShow),
      Keyboard.addListener('keyboardDidHide', onHide),
    ];
    return () => {
      clearInterval(watch);
      subs.forEach((s) => s.remove());
    };
  }, [enabled, reveal]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
  }, []);

  return {
    enabled,
    scrollRef,
    onScroll,
    /** Extra bottom padding for the scroll content while the keyboard is up. */
    keyboardPadding: enabled ? keyboardHeight : 0,
  };
}
