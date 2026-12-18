import React, { useCallback, useEffect, useRef, useState } from "react";
import { Timer, useTimer } from "@ark-ui/react/timer";
import { Pause, Play, Plus, RotateCcw, X } from "lucide-react";
import { getProgressedValues, TimerType, useTimerStore } from "../storages/timerStore";
import {
  IonAlert,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonModal,
  IonRow,
  IonText,
  IonToolbar,
  IonFooter,
  IonTitle,
  IonInput,
} from "@ionic/react";
import { useSound } from "react-sounds";
// import { useShallow } from "zustand/shallow";

function EMOM({ timer }: { timer: TimerType }) {
  // const updateInfos = useTimerStore(useShallow((state) => ({ ...state.timers.find((t) => t.id === timer.id) })));
  const [completed, setCompleted] = useState(false);
  const arkTimer = useTimer({
    targetMs: timer.durationMinutes * 60 * 1000,
    interval: 1,
    onComplete: () => setCompleted(true),
    onTick: handleTick,
  });
  const warningSound = useSound("notification/warning");
  const successSound = useSound("notification/success");
  const completedSound = useSound("notification/completed");

  const handleReset = useCallback(() => {
    arkTimer.pause();
    lastPlayedSecond.current = null;
    lastPlayedMinute.current = null;
    setCompleted(false);
    arkTimer.reset();
  }, [arkTimer]);

  // Track the last second played so sub-second intervals don't repeat the sound
  const lastPlayedSecond = useRef<number | null>(null);
  const lastPlayedMinute = useRef<number | null>(null);

  function handleTick(details: {
    value: number; // total milliseconds remaining/elapsed
    time: { days: number; hours: number; minutes: number; seconds: number; milliseconds: number };
  }) {
    const currentSeconds = details.time.seconds;
    const currentMinutes = details.time.minutes;

    if (
      (currentSeconds === 0 && lastPlayedSecond.current !== currentSeconds) ||
      lastPlayedMinute.current !== currentMinutes
    ) {
      lastPlayedSecond.current = currentSeconds;
      lastPlayedMinute.current = currentMinutes;
      warningSound.play({ rate: 1 }).finally(() => {});
    }

    if (
      (currentSeconds === timer.restAt + (arkTimer.time.minutes < timer.progression ? 1 : 0) &&
        lastPlayedSecond.current !== currentSeconds) ||
      lastPlayedMinute.current !== currentMinutes
    ) {
      lastPlayedSecond.current = currentSeconds;
      lastPlayedMinute.current = currentMinutes;
      warningSound
        .play({ rate: 1.5 })
        .then(() => warningSound.play({ rate: 2 }))
        .then(() => warningSound.play({ rate: 3 }))
        // .then(() => warningSound.play({ rate: 4 }))
        // .then(() => warningSound.play({ rate: 5 }))
        .finally(() => successSound.play());
    }
  }

  const modal = useRef<HTMLIonModalElement>(null);
  const TIMER_UNITS = [
    { type: "minutes", label: "Min", separator: ":" },
    { type: "seconds", label: "Sec", separator: "." },
    { type: "milliseconds", label: "MS", separator: "" },
  ] as const;

  useEffect(() => {
    if (completed && !arkTimer.running) {
      setCompleted(false);
      warningSound
        .play({ rate: 1.75 })
        .then(() => warningSound.play({ rate: 2 }))
        .then(() => warningSound.play({ rate: 3 }))
        // .then(() => warningSound.play({ rate: 4 }))
        // .then(() => warningSound.play({ rate: 5 }))
        .then(() => completedSound.play())
        .finally(() => {
          handleReset();
        });
    }
  }, [completed, arkTimer, warningSound, completedSound, handleReset]);

  return (
    <>
      <IonButton
        color="light"
        id={"open-modal" + timer.id}
        size="large"
        expand="block"
        className="ion-no-padding aspect-square"
      >
        <IonGrid className="ion-no-padding">
          <IonRow>
            <IonCol className="ion-text-center">
              <IonText className="ion-text-nowrap">{minutesToReadableString(timer.durationMinutes)}</IonText>
            </IonCol>
          </IonRow>
          <IonRow>
            <IonCol className="ion-text-center">
              <IonText color="medium">
                {timer.restAt}+{timer.progression}
              </IonText>
            </IonCol>
          </IonRow>
        </IonGrid>
      </IonButton>

      <IonModal ref={modal} trigger={"open-modal" + timer.id} className="ion-padding">
        <IonHeader>
          <IonToolbar>
            <IonTitle>{minutesToReadableString(timer.durationMinutes, false)}</IonTitle>
            <IonButtons slot="start">
              <IonButton onClick={() => modal.current?.dismiss()}>
                <X />
              </IonButton>
            </IonButtons>

            <IonButton
              id={"delete-habit" + timer.id}
              className="ion-margin-end"
              slot="end"
              fill="outline"
              color="danger"
            >
              DELETE
            </IonButton>
            <IonAlert
              trigger={"delete-habit" + timer.id}
              buttons={[
                { text: "Cancel", role: "cancel" },
                {
                  text: "DELETE",
                  handler: () => {
                    modal.current?.dismiss();
                    useTimerStore.getState().removeTimer(timer.id);
                  },
                },
              ]}
              message="Are you sure?"
            />
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <div className="grid h-full grid-rows-[1fr_auto]">
            <div className="flex min-h-full flex-col items-center justify-center gap-6">
              <Timer.RootProvider value={arkTimer}>
                {/* Single unified card instead of 3 separate cards */}
                <IonCard className="ion-no-margin w-full max-w-xs rounded-2xl">
                  <IonCardContent className="p-6">
                    <Timer.Area className="flex items-center justify-center gap-2">
                      {TIMER_UNITS.map(({ type, label, separator }) => (
                        <div key={type} className="flex items-baseline gap-2">
                          <div className="flex min-w-14 flex-col items-center">
                            <Timer.Item
                              type={type}
                              className="font-mono text-4xl font-bold tabular-nums leading-none"
                            />
                            <IonText
                              color="medium"
                              className="mt-1.75 text-[10px] font-medium uppercase tracking-widest"
                            >
                              {label}
                            </IonText>
                          </div>
                          {separator && (
                            <Timer.Separator className="pb-4 text-3xl font-light opacity-50">
                              <IonText color="medium">{separator}</IonText>
                            </Timer.Separator>
                          )}
                        </div>
                      ))}
                    </Timer.Area>
                  </IonCardContent>
                </IonCard>

                {/* Clean flexbox row for controls */}
                <Timer.Control className="flex items-center justify-center gap-3 pt-6">
                  <Timer.ActionTrigger hidden={arkTimer.running || arkTimer.paused} action="start" asChild>
                    <IonButton color="light" shape="round" aria-label="Start">
                      <Play size={18} />
                    </IonButton>
                  </Timer.ActionTrigger>
                  <Timer.ActionTrigger action="pause" asChild>
                    <IonButton color="light" shape="round" aria-label="Pause">
                      <Pause size={18} />
                    </IonButton>
                  </Timer.ActionTrigger>
                  <Timer.ActionTrigger action="resume" asChild>
                    <IonButton color="light" shape="round" aria-label="Resume">
                      <Play size={18} />
                    </IonButton>
                  </Timer.ActionTrigger>
                  <Timer.ActionTrigger action="reset" asChild>
                    <IonButton color="light" shape="round" aria-label="Reset" onClick={handleReset}>
                      <RotateCcw size={18} />
                    </IonButton>
                  </Timer.ActionTrigger>
                  <Timer.ActionTrigger hidden={!completed} action="restart" asChild>
                    <IonButton color="light" shape="round" aria-label="Restart" onClick={handleReset}>
                      <RotateCcw size={18} />
                    </IonButton>
                  </Timer.ActionTrigger>
                </Timer.Control>
              </Timer.RootProvider>
            </div>
            <IonFooter className="ion-padding">
              <div className=" grid grid-cols-2 gap-4">
                <IonInput
                  labelPlacement="stacked"
                  type="text"
                  placeholder="Rest at (seconds)"
                  value={timer.restAt}
                  label="Rest at:"
                  onIonInput={(e) => {
                    const newNumber = Number(e.detail.value) < 60 ? Number(e.detail.value) : 60;
                    if (!Number.isInteger(newNumber) || newNumber <= 0) return;
                    useTimerStore.getState().updateTimer(timer.id, { restAt: newNumber });
                  }}
                />
                <IonButton
                  expand="block"
                  color="light"
                  className="ion-margin text-white"
                  onClick={() => {
                    const { newProgression, newRestAt } = getProgressedValues(
                      timer.durationMinutes,
                      Math.floor(timer.restAt) + 1,
                      Math.floor(timer.progression),
                    );
                    useTimerStore.getState().updateTimer(timer.id, {
                      progression: newProgression,
                      restAt: newRestAt,
                    });
                  }}
                >
                  <Plus />
                </IonButton>
                <IonInput
                  labelPlacement="stacked"
                  type="text"
                  placeholder="Progression (less than duration, seconds)"
                  value={timer.progression}
                  label="Progression:"
                  onIonInput={(e) => {
                    if (!Number.isInteger(e.detail.value)) return;
                    const { newProgression, newRestAt } = getProgressedValues(
                      timer.durationMinutes,
                      Math.floor(timer.restAt),
                      Math.floor(Number(e.detail.value)),
                    );
                    useTimerStore.getState().updateTimer(timer.id, {
                      progression: newProgression,
                      restAt: newRestAt,
                    });
                  }}
                />{" "}
                <IonButton
                  expand="block"
                  color="light"
                  className="ion-margin text-white"
                  onClick={() => {
                    const { newProgression, newRestAt } = getProgressedValues(
                      timer.durationMinutes,
                      Math.floor(timer.restAt),
                      Math.floor(timer.progression) + 1,
                    );
                    useTimerStore.getState().updateTimer(timer.id, {
                      progression: newProgression,
                      restAt: newRestAt,
                    });
                  }}
                >
                  <Plus />
                </IonButton>
              </div>
            </IonFooter>
          </div>
        </IonContent>
      </IonModal>
    </>
  );
}

export default EMOM;

function minutesToReadableString(totalMinutes: number, concise: boolean = true): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return concise ? `${minutes}m` : `${minutes} minute\\s`;
  if (minutes === 0) return concise ? `${hours}h` : `${hours} hour\\s`;
  return `${hours}h ${minutes}m`;
}
