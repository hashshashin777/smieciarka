import React, { useState } from "react";
import { View, Text, Image, Pressable } from "react-native";
import Slider from "@react-native-community/slider";
import * as Picker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { squareCrop } from "../utils/squareCrop";

export function AvatarEditor({
  ink,
  save,
  busy,
}: {
  ink: string;
  save: (uri: string) => Promise<void>;
  busy: boolean;
}) {
  const [asset, setAsset] = useState<Picker.ImagePickerAsset>();
  const [zoom, Z] = useState(1),
    [x, X] = useState(0.5),
    [y, Y] = useState(0.5);
  const [error, setError] = useState(""),
    [working, setWorking] = useState(false);
  const crop = asset ? squareCrop(asset.width, asset.height, zoom, x, y) : null;
  async function pick(camera: boolean) {
    setError("");
    try {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
        throw Error();
      const launch = camera
        ? Picker.launchCameraAsync
        : Picker.launchImageLibraryAsync;
      const result = await launch({ mediaTypes: ["images"], quality: 1 });
      if (!result.canceled) {
        setAsset(result.assets[0]);
        Z(1);
        X(0.5);
        Y(0.5);
      }
    } catch {
      setError("Nie można otworzyć zdjęcia. Sprawdź uprawnienia.");
    }
  }
  async function upload() {
    if (!asset || !crop) return;
    setWorking(true);
    setError("");
    try {
      const rendered = await ImageManipulator.manipulate(asset.uri)
        .crop(crop)
        .resize({ width: 384 })
        .renderAsync();
      const file = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: 0.78,
        base64: true,
      });
      if (!file.base64 || file.base64.length > 349950) throw Error();
      await save("data:image/jpeg;base64," + file.base64);
    } catch {
      setError("Nie udało się przygotować zdjęcia. Wybierz inny plik.");
    } finally {
      setWorking(false);
    }
  }
  const action = (title: string, fn: () => void) => (
    <Pressable
      disabled={busy || working}
      accessibilityRole="button"
      onPress={fn}
      style={{ padding: 15, borderRadius: 14, backgroundColor: "#065F46" }}
    >
      <Text style={{ color: "white", textAlign: "center" }}>{title}</Text>
    </Pressable>
  );
  const slider = (
    title: string,
    v: number,
    set: (n: number) => void,
    min = 0,
    max = 1,
  ) => (
    <>
      <Text style={{ color: ink }}>{title}</Text>
      <Slider
        accessibilityLabel={title}
        minimumValue={min}
        maximumValue={max}
        value={v}
        onValueChange={set}
        minimumTrackTintColor="#10B981"
      />
    </>
  );
  const scale = crop ? 210 / crop.width : 1;
  return (
    <>
      {action("Zrób zdjęcie", () => pick(true))}
      {action("Wybierz z galerii", () => pick(false))}
      {asset && crop && (
        <>
          <View
            style={{
              alignSelf: "center",
              width: 210,
              height: 210,
              overflow: "hidden",
              borderRadius: 105,
            }}
          >
            <Image
              source={{ uri: asset.uri }}
              style={{
                width: asset.width * scale,
                height: asset.height * scale,
                left: -crop.originX * scale,
                top: -crop.originY * scale,
              }}
            />
          </View>
          {slider("Powiększenie", zoom, Z, 1, 4)}
          {slider("Poziomo", x, X)}
          {slider("Pionowo", y, Y)}
          {action("Zapisz zdjęcie", upload)}
        </>
      )}
      {!!error && <Text style={{ color: ink }}>{error}</Text>}
    </>
  );
}
