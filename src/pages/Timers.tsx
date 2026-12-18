import { IonAlert, IonButton, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from "@ionic/react";
import { useState } from "react";
import Timer from "../components/EMOM";
import { useTimerStore } from "../storages/timerStore";

const Timers: React.FC = () => {
  const timers = useTimerStore((state) => state.timers);
  const [addAlertOpen, setAddAlertOpen] = useState(false);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar className="ion-padding-horizontal">
          <IonTitle>Timer EMOMS</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonHeader collapse="condense">
          <IonToolbar>
            <IonTitle size="large">Timer EMOMS</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonButton expand="block" color="light" className="ion-margin text-white" onClick={() => setAddAlertOpen(true)}>
          Add Timer EMOMS
        </IonButton>
        <IonAlert
          isOpen={addAlertOpen}
          onDidDismiss={() => setAddAlertOpen(false)}
          header="Timer EMOM"
          buttons={[
            { text: "Cancel", role: "cancel" },
            {
              text: "ADD",
              handler: (data) => {
                const durationMinutes = Number(data.durationMinutes);
                const restAt = Number(data.restAt);
                let progression = Number(data.progression);
                if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) return false;
                if (!Number.isInteger(restAt) || restAt <= 0) return false;
                if (!Number.isInteger(progression) || progression <= 0) progression = 0;
                useTimerStore.getState().addTimer(durationMinutes, restAt, progression);
              },
            },
          ]}
          inputs={[
            { name: "durationMinutes", type: "number", min: 1, placeholder: "Duration (minutes)" },
            { name: "restAt", type: "number", min: 1, placeholder: "Rest at (seconds)", max: 60 },
            {
              name: "progression",
              type: "number",
              min: 0,
              placeholder: "Progression (less than duration, seconds)",
            },
          ]}
        />
        <div className="w-full px-4">
          {timers.length === 0 ? (
            <p className="ion-text-center ion-padding">Add a timer to get started.</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
              {timers.map((timer) => (
                <Timer key={timer.id} timer={timer} />
              ))}
            </div>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Timers;
