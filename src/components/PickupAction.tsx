import React, { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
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
  return (
    <View
      style={{
        backgroundColor: "#E5F5EF",
        padding: 9,
        borderRadius: 10,
        gap: 6,
      }}
    >
      {step === "confirm" && (
        <Text>
          Czy ta osoba odebrała rzecz? Potwierdzenie jest ostateczne i pozwoli
          jej dodać opinię.
        </Text>
      )}
      {step === "write" && (
        <TextInput
          accessibilityLabel="Publiczna opinia"
          placeholder="Publiczna opinia bez danych osobowych"
          multiline
          value={body}
          onChangeText={setBody}
          maxLength={500}
        />
      )}
      {!!note && <Text>{note}</Text>}
      {step !== "done" && (
        <Pressable disabled={busy} accessibilityRole="button" onPress={press}>
          <Text
            style={{ paddingVertical: 6, color: "#065F46", fontWeight: "700" }}
          >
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
    </View>
  );
}
