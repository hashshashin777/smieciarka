import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useThemeStyles } from "../hooks/useThemeStyles";
import { supabase } from "../services/supabase";

export function PickupAction({
  id,
  sender,
  mine,
}: {
  id: string;
  sender: string;
  mine: boolean;
}) {
  const styles = useThemeStyles(baseStyles);
  const [step, setStep] = useState<"start" | "confirm" | "write" | "done">(
    "start",
  );
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [body, setBody] = useState("");
  async function press() {
    if (!supabase || busy) return;
    setBusy(true);
    setNote("");
    try {
      if (step === "start") {
        const item = await supabase
          .from("items")
          .select("status,type")
          .eq("id", id)
          .single();
        if (item.error) throw item.error;
        if (item.data.type !== "oddam" || item.data.status !== "taken") {
          setNote(
            "Opinie są dostępne po oznaczeniu rzeczy z „Oddam” jako oddanej.",
          );
          return;
        }
        const confirmation = await supabase
          .from("pickup_confirmations")
          .select("item_id")
          .eq("item_id", id)
          .maybeSingle();
        if (confirmation.error) throw confirmation.error;
        if (mine && !confirmation.data) {
          setNote("Autor musi najpierw potwierdzić odbiorcę w rozmowie.");
          return;
        }
        if (!mine && confirmation.data) {
          setNote("Odbiorca został już potwierdzony.");
          setStep("done");
          return;
        }
        if (mine) {
          const existing = await supabase
            .from("pickup_reviews")
            .select("item_id")
            .eq("item_id", id)
            .maybeSingle();
          if (existing.error) throw existing.error;
          if (existing.data) {
            setStep("done");
            setNote("Opinia została już dodana.");
            return;
          }
        }
        setStep(mine ? "write" : "confirm");
        return;
      }
      if (mine && !body.trim()) {
        setNote("Wpisz opinię.");
        return;
      }
      const result = mine
        ? await supabase
            .from("pickup_reviews")
            .insert({ item_id: id, body: body.trim() })
        : await supabase
            .from("pickup_confirmations")
            .insert({ item_id: id, recipient: sender });
      if (result.error) throw result.error;
      setStep("done");
      setNote(mine ? "Opublikowano opinię." : "Potwierdzono odbiorcę.");
    } catch {
      setNote(
        "Nie można teraz zapisać lub odczytać potwierdzenia. Spróbuj ponownie.",
      );
    } finally {
      setBusy(false);
    }
  }
  const expanded = !!note || step !== "start";
  return (
    <View style={[styles.panel, expanded && styles.expanded]}>
      {step === "confirm" && (
        <Text style={styles.text}>
          Czy ta osoba odebrała rzecz? Potwierdzenie jest ostateczne i pozwoli
          jej dodać opinię.
        </Text>
      )}
      {step === "write" && (
        <TextInput
          style={styles.review}
          accessibilityLabel="Publiczna opinia"
          placeholder="Publiczna opinia bez danych osobowych"
          multiline
          value={body}
          onChangeText={setBody}
          maxLength={500}
        />
      )}
      {!!note && <Text style={styles.text} accessibilityLiveRegion="polite">{note}</Text>}
      {step !== "done" && (
        <Pressable style={styles.button} disabled={busy} accessibilityRole="button" onPress={press}>
          <Text style={styles.label}>
            {busy
              ? "Proszę czekać…"
              : step === "write"
                ? "Opublikuj opinię"
                : step === "confirm"
                  ? "Tak, potwierdzam"
                  : mine
                    ? "Opinia po odbiorze"
                    : "Potwierdź odbiorcę"}
          </Text>
        </Pressable>
      )}
      {expanded && step !== "done" && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => { setStep("start"); setNote(""); }}
          style={styles.button}
        >
          <Text style={styles.label}>Zamknij</Text>
        </Pressable>
      )}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  panel: { backgroundColor: "#ECFDF5", borderRadius: 10, maxWidth: "100%" },
  expanded: { width: "100%", flexDirection: "row", flexWrap: "wrap", alignItems: "center", paddingHorizontal: 6, paddingTop: 6 },
  text: { width: "100%", color: "#0F172A", padding: 4 },
  review: { width: "100%", minHeight: 44, maxHeight: 90, backgroundColor: "#FFFFFF", color: "#0F172A", borderRadius: 8, padding: 8 },
  button: { minHeight: 44, paddingHorizontal: 10, justifyContent: "center", maxWidth: "100%" },
  label: { color: "#065F46", fontWeight: "700" },
});
