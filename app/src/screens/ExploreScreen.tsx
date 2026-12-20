import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRoute, RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api';
import { useAuth } from '../auth';
import { useNav, TabParamList } from '../nav';
import { colors, PLANS } from '../theme';
import { Avatar, Button, Chip, Empty, Loading, StatusDot, StatusPill, Stars } from '../ui';
import { User } from '../types';
import { Coords, getCurrentCoords } from '../location';
import { formatRate, lowestRate } from '../utils';

const QUICK = ['Driver', 'Carpenter', 'Painter', 'Plumber', 'Electrician', 'Software Engineer', 'Doctor', 'Teacher', 'Photographer', 'Cook'];

export function UserRow({ u }: { u: User }) {
  const nav = useNav();
  const best = u.skills.map(lowestRate).find(Boolean);
  const cur = u.skills[0]?.currency ?? 'INR';
  const unit = best ? PLANS.find((p) => p.key === best.plan)?.unit : '';
  return (
    <Pressable
      onPress={() => nav.navigate('Profile', { userId: u.id })}
      style={{ backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', maxWidth: 680, width: '100%', alignSelf: 'center' }}
    >
      <View style={{ alignSelf: 'flex-start' }}>
        <Avatar uri={u.avatar} name={u.name} size={60} />
        <View style={{ position: 'absolute', right: -1, bottom: -1 }}>
          <StatusDot status={u.status} size={16} />
        </View>
      </View>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={{ fontWeight: '800', fontSize: 16, color: colors.text }}>{u.name}</Text>
        <Text style={{ color: colors.primary, fontWeight: '600', marginTop: 2 }} numberOfLines={1}>
          {u.skills.map((s) => s.name).join(' · ')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
          <Stars value={u.ratingAvg} />
          <Text style={{ marginLeft: 4, color: colors.muted, fontSize: 12 }}>
            {u.ratingCount ? `${u.ratingAvg.toFixed(1)} (${u.ratingCount})` : 'New'}
          </Text>
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>
          {[u.city, u.distanceKm != null ? `${u.distanceKm} km away` : null, `${u.completedJobs} jobs`].filter(Boolean).join(' · ')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, justifyContent: 'space-between' }}>
          <StatusPill status={u.status} />
          {best ? (
            <Text style={{ fontWeight: '800', color: colors.text }}>
              {formatRate(best.amount, cur)}
              <Text style={{ fontWeight: '500', color: colors.muted }}>/{unit}</Text>
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function ExploreScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<TabParamList, 'Explore'>>();
  const nav = useNav();
  const { guestMode } = useAuth();
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [sort, setSort] = useState<'rating' | 'nearby'>('rating');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const seq = useRef(0);

  useEffect(() => {
    if (route.params?.q) setQ(route.params.q);
  }, [route.params?.q]);

  const search = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const r = await api.get<{ users: User[] }>('/search', {
        q: q.trim(),
        city: city.trim(),
        sort: sort === 'nearby' && coords ? 'nearby' : 'rating',
        lat: coords?.lat,
        lng: coords?.lng,
        radiusKm: 50,
        availableOnly: availableOnly ? 1 : undefined,
      });
      if (mine === seq.current) {
        setUsers(r.users);
        setError('');
      }
    } catch (e) {
      if (mine === seq.current) {
        setUsers([]);
        setError((e as Error).message || 'Could not load talent right now.');
      }
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [q, city, sort, coords, availableOnly]);

  // Debounce typing.
  useEffect(() => {
    const t = setTimeout(search, 350);
    return () => clearTimeout(t);
  }, [search]);

  const toggleNearby = async () => {
    if (sort === 'nearby') {
      setSort('rating');
      setCoords(null);
      return;
    }
    const c = await getCurrentCoords();
    if (c) {
      setCoords(c);
      setSort('nearby');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 14 }}>
        <View style={{ width: '100%', maxWidth: 980, alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '900', letterSpacing: 1.2 }}>SKILLCONNECT MARKETPLACE</Text>
              <Text style={{ color: colors.text, fontSize: 25, fontWeight: '900', marginTop: 3 }}>Find your next great partner</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 3 }}>Explore local skills, clear rates and real reviews.</Text>
            </View>
            {guestMode ? <Button title="Sign in" icon="person-outline" variant="outline" onPress={() => nav.navigate('Login')} style={{ minHeight: 40, paddingVertical: 8, paddingHorizontal: 12 }} /> : null}
          </View>
          {guestMode ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#eeedff', borderRadius: 14, paddingHorizontal: 13, paddingVertical: 10, marginBottom: 12 }}>
              <Ionicons name="eye-outline" size={18} color={colors.primary} />
              <Text style={{ color: colors.text, flex: 1, marginLeft: 8, fontSize: 12 }}>Guest preview — browse profiles and rates freely. Sign in when you're ready to connect.</Text>
            </View>
          ) : null}
          <View style={{ backgroundColor: '#fff', borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 12 }}>
              <Ionicons name="search" size={19} color={colors.primary} />
              <TextInput value={q} onChangeText={setQ} placeholder="What are you looking for? Try driver, carpenter, or Ramesh" placeholderTextColor="#9ca3af" style={{ flex: 1, paddingVertical: 13, paddingHorizontal: 9, fontSize: 15 }} autoCorrect={false} />
              {q ? (
                <Pressable onPress={() => setQ('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 12, marginTop: 8 }}>
              <Ionicons name="location-outline" size={19} color={colors.primary} />
              <TextInput value={city} onChangeText={setCity} placeholder="City or neighborhood" placeholderTextColor="#9ca3af" style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 9, fontSize: 15 }} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
              <Chip label={sort === 'nearby' ? 'Nearby: on' : 'Near me'} selected={sort === 'nearby'} onPress={toggleNearby} />
              <Chip label="Available now" selected={availableOnly} onPress={() => setAvailableOnly((v) => !v)} />
              {QUICK.map((s) => (
                <Chip key={s} label={s} selected={q.toLowerCase() === s.toLowerCase()} onPress={() => setQ(q.toLowerCase() === s.toLowerCase() ? '' : s)} />
              ))}
            </ScrollView>
          </View>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 11, marginLeft: 3 }}>{users.length ? `${users.length} skilled people to explore` : 'Fresh talent and trusted local services'}</Text>
        </View>
      </View>
      {loading && !users.length ? (
        <Loading />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(u) => u.id}
          contentContainerStyle={{ padding: 14, paddingTop: 4 }}
          renderItem={({ item }) => <UserRow u={item} />}
          ListHeaderComponent={users.length ? <Text style={{ color: colors.muted, marginBottom: 8, fontSize: 12 }}>{sort === 'nearby' ? 'Closest first' : 'Highest rated first'}</Text> : undefined}
          ListEmptyComponent={<Empty text={error || 'No one found. Try another skill, name or city.'} />}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </View>
  );
}
