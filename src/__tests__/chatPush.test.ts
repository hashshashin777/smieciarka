import { Platform } from 'react-native';
import { supabase } from '../services/supabase';
import { getPushPermissionStatus, registerForPushNotificationsAsync } from '../services/notifications';
import { hasChatPush, syncChatPush } from '../services/radarCloud';

jest.mock('../services/supabase',()=>({supabase:{rpc:jest.fn()}}));
jest.mock('../services/notifications',()=>({
  getPushPermissionStatus:jest.fn(), registerForPushNotificationsAsync:jest.fn()
}));
jest.mock('../services/storageCache',()=>({}));
jest.mock('@react-native-async-storage/async-storage',()=>{
  const values=new Map();
  return {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k)};
});

test('chat subscribes independently, refreshes the token and unregisters on opt-out',async()=>{
  expect(Platform.OS).not.toBe('web');
  const rpc=supabase!.rpc as jest.Mock;
  (getPushPermissionStatus as jest.Mock).mockResolvedValue('granted');
  (registerForPushNotificationsAsync as jest.Mock).mockResolvedValueOnce('first').mockResolvedValueOnce('second');
  rpc.mockResolvedValueOnce({data:'device'}).mockResolvedValueOnce({data:'updated'}).mockResolvedValueOnce({data:null});
  await syncChatPush('user','',true);
  expect(hasChatPush('user')).toBe(true);
  expect(hasChatPush('other')).toBe(false);
  await syncChatPush('user','',true);
  await syncChatPush('user','',false);
  expect(hasChatPush('user')).toBe(false);
  expect(rpc.mock.calls).toEqual([
    ['chat_device',{account:'user',previous:null,destination:{token:'first'}}],
    ['chat_device',{account:'user',previous:'device',destination:{token:'second'}}],
    ['chat_device',{account:'user',previous:'updated',destination:null}]
  ]);
});

test('no permission means no token request on startup',async()=>{
  jest.clearAllMocks();
  (getPushPermissionStatus as jest.Mock).mockResolvedValue('undetermined');
  await syncChatPush('user','',true);
  expect(registerForPushNotificationsAsync).not.toHaveBeenCalled();
  expect(supabase!.rpc).not.toHaveBeenCalled();
});
