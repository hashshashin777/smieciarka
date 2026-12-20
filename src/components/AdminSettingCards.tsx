import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { defaults, type Field, type GlobalSettings } from '../utils/globalSettings';
import { help } from '../utils/adminSettings';
import { clockField, displayValue, parseNumber, suggestions, type Setting } from '../utils/settingCards';
import { SettingLabel } from './SettingLabel';

type Props = {
  cards: { title: string; rows: Setting[] }[];
  values: GlobalSettings;
  saved: GlobalSettings;
  locked: boolean;
  change: (key: Field, value: number) => void;
};

export function AdminSettingCards({ cards, values, saved, locked, change }: Props) {
  const [wide, setWide] = useState(false);
  const [editing, edit] = useState<Setting | null>(null);
  return (
    <View style={s.cards} onLayout={e => setWide(e.nativeEvent.layout.width >= 880)}>
      {cards.map(({ title, rows }) => (
        <View key={title} style={[s.card, wide && cards.length > 1 && s.half]}>
          <View style={s.heading}>
            <View style={s.accent} />
            <Text style={s.title}>{title}</Text>
          </View>
          {rows.map(field => {
            const { key, label, min, max, unit } = field;
            const value = values[key];
            const dirty = saved[key] !== value;
            const step = (direction: -1 | 1) => {
              const disabled = locked || value + direction < min || value + direction > max;
              return (
                <TouchableOpacity accessibilityRole="button"
                  accessibilityLabel={(direction === 1 ? 'Zwiększ: ' : 'Zmniejsz: ') + label}
                  disabled={disabled} onPress={() => change(key, value + direction)} style={s.step}>
                  <MaterialCommunityIcons name={direction === 1 ? 'plus' : 'minus'} size={18} color={disabled ? '#9EAFAB' : '#07664D'} />
                </TouchableOpacity>
              );
            };
            return (
              <View key={key} style={[s.line, dirty && s.changed]}>
                <View style={[s.name, !unit && s.toggleName]}>
                  <SettingLabel label={label} description={help[key]} style={s.label} />
                  {dirty && <Text style={s.old}>Zapisano wcześniej · {displayValue(field, saved[key])}</Text>}
                </View>
                {!unit ? (
                  <Switch accessibilityLabel={label} disabled={locked} value={!!value}
                    trackColor={{false:'#CEDBD7', true:'#078061'}} onValueChange={v => change(key, Number(v))} />
                ) : (
                  <View style={s.stepper}>
                    {step(-1)}
                    <TouchableOpacity accessibilityRole="button" disabled={locked} style={s.valueButton}
                      accessibilityLabel={'Edytuj: ' + label} accessibilityValue={{text:displayValue(field,value)}}
                      onPress={() => edit(field)}>
                      <Text style={s.value}>{displayValue(field,value)}</Text>
                    </TouchableOpacity>
                    {step(1)}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ))}
      {editing && <NumberPicker field={editing} value={values[editing.key]} cancel={() => edit(null)}
        apply={n => { if (!locked) change(editing.key,n); edit(null); }} locked={locked} />}
    </View>
  );
}

function NumberPicker({ field, value, apply, cancel, locked }: {
  field: Setting; value: number; apply: (n:number) => void; cancel: () => void; locked: boolean;
}) {
  const [text, setText] = useState(String(value));
  const n = parseNumber(text, field);
  const { key, label, unit, min, max } = field;
  const hour = clockField(key);
  const disabled = n === null || locked;
  const submit = () => { if (n !== null && !locked) apply(n); };
  return (
    <Modal transparent animationType="fade" onRequestClose={cancel}>
      <KeyboardAvoidingView style={s.layer} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TouchableOpacity accessible={false} style={StyleSheet.absoluteFill} onPress={cancel} />
        <View style={s.sheet} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheetContent}>
            <View style={s.head}>
              <View style={{flex:1}}><SettingLabel style={s.title} label={label} description={help[key]} /></View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Anuluj edycję" onPress={cancel} style={s.step}>
                <MaterialCommunityIcons name="close" size={22} color="#395C53" />
              </TouchableOpacity>
            </View>
            <View style={[s.entry, n === null && s.invalid]}>
              <TextInput value={text} selectTextOnFocus keyboardType="number-pad" returnKeyType="done"
                accessibilityLabel={'Wartość: ' + label} onChangeText={setText} style={s.input} onSubmitEditing={submit} />
              <Text style={s.value}>{hour ? ':00' : unit}</Text>
            </View>
            <Text accessibilityLiveRegion="polite" style={[s.note,n === null && s.error]}>
              {n === null ? 'Wpisz liczbę całkowitą od ' + min + ' do ' + max + '.' :
                'Zakres ' + min + '–' + max + ' · Domyślnie ' + displayValue(field, defaults[key])}
            </Text>
            {(unit === 'm' || unit === 'km') && (
              <Slider value={n ?? value} minimumValue={min} maximumValue={max} step={1}
                accessibilityLabel={'Odległość: ' + label} onValueChange={v => setText(String(Math.round(v)))}
                style={{height:44}} minimumTrackTintColor="#08765B" thumbTintColor="#08765B" />
            )}
            <Text style={s.caption}>{hour ? 'Wybierz godzinę' : 'Szybki wybór'}</Text>
            <View style={s.choices}>
              {suggestions(field).map(v => (
                <TouchableOpacity key={v} accessibilityRole="button" accessibilityState={{selected:n===v}}
                  style={[s.chip,n===v && s.selected]} onPress={() => setText(String(v))}>
                  <Text style={[s.value,n===v && s.white]}>{displayValue(field,v)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {locked && <Text style={s.error}>Zamknij okno i sprawdź aktualną wersję ustawień.</Text>}
          </ScrollView>
          <View style={s.footer}>
              <TouchableOpacity accessibilityRole="button" style={s.cancel} onPress={cancel}><Text style={s.value}>Anuluj</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={[s.confirm, disabled && s.disabled]} disabled={disabled} onPress={submit}>
                <Text style={s.white}>Zastosuj</Text>
              </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  cards: { flexDirection:'row',flexWrap:'wrap',alignItems:'flex-start',justifyContent:'space-between',rowGap:14 },
  card: { width:'100%',backgroundColor:'#FFFFFF',borderRadius:18,borderWidth:1,borderColor:'#DBE6E2',overflow:'hidden' },
  half: { width:'49.2%' },
  heading: { flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:15,paddingVertical:14 },
  accent: { width:4,height:17,borderRadius:2,backgroundColor:'#FA7319' },
  title: { color:'#103E33',fontWeight:'700',fontSize:17,flexShrink:1 },
  line: { flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',borderTopWidth:1,borderColor:'#ECF1EF',paddingHorizontal:13,paddingVertical:9,rowGap:4 },
  name: { flexGrow:1,flexShrink:1,flexBasis:132 },
  toggleName: { flexBasis:120 },
  label: { color:'#263E39',fontSize:14,lineHeight:20,fontWeight:'600' },
  changed: { backgroundColor:'#F0FAF5' },
  old: { color:'#31705E',fontSize:12,marginBottom:5 },
  stepper: { flexDirection:'row',alignItems:'center',backgroundColor:'#F1F6F4',borderRadius:13,marginLeft:'auto',maxWidth:'100%' },
  step: { width:44,height:44,alignItems:'center',justifyContent:'center' },
  valueButton: { minWidth:74,minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:5,flexShrink:1 },
  value: { color:'#075D47',fontWeight:'700',fontSize:14,fontVariant:['tabular-nums'] },
  layer: { flex:1,alignItems:'center',justifyContent:'center',padding:14,backgroundColor:'rgba(6,33,26,0.46)' },
  sheet: { width:'100%',maxWidth:420,maxHeight:'90%',backgroundColor:'white',borderRadius:22,overflow:'hidden' },
  footer: { flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:18,paddingVertical:10,borderTopWidth:1,borderColor:'#DBE6E2' },
  sheetContent: { padding:18,gap:12 },
  head: { flexDirection:'row',alignItems:'center',gap:8 },
  entry: { borderWidth:1,borderColor:'#45927D',backgroundColor:'#F5FAF8',flexDirection:'row',alignItems:'center',paddingHorizontal:16,borderRadius:14 },
  input: { flex:1,fontSize:26,fontWeight:'700',color:'#113C30',paddingVertical:12 },
  note: { color:'#546B66',fontSize:13 },
  invalid: { borderColor:'#B64028' },
  error: { color:'#A3301B' },
  caption: { color:'#243E37',fontSize:14,fontWeight:'700',marginTop:4 },
  choices: { flexDirection:'row',flexWrap:'wrap',gap:7 },
  chip: { minHeight:44,minWidth:62,paddingHorizontal:10,alignItems:'center',justifyContent:'center',borderRadius:12,backgroundColor:'#EEF5F2' },
  selected: { backgroundColor:'#07654E' },
  disabled: { backgroundColor:'#72847F' },
  cancel: { flex:1,alignItems:'center',paddingVertical:15 },
  confirm: { flex:2,alignItems:'center',paddingVertical:15,borderRadius:13,backgroundColor:'#067459' },
  white: { color:'#FFF',fontSize:15,fontWeight:'700' },
});
