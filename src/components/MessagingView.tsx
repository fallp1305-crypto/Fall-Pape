import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ImagePlus, MessageSquare, Send, Tag, X } from 'lucide-react';
import type { Conversation, Currency, Product, UserProfile } from '../types';
import { formatMoney } from '../i18n';
import { apiFetch } from '../utils/api';

interface MessagingViewProps {
  currentUser: UserProfile | null;
  authToken: string;
  currency: Currency;
  conversations: Conversation[];
  products: Product[];
  activeConversationId: string | null;
  negotiateProduct: Product | null;
  onSelectConversation: (id: string) => void;
  onAddNegotiatedToCart: (product: Product, negotiatedPrice: number) => void;
  onRequireAuth: () => void;
  onRefreshMarketplace: () => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const MessagingView: React.FC<MessagingViewProps> = ({
  currentUser,
  authToken,
  currency,
  conversations,
  products,
  activeConversationId,
  negotiateProduct,
  onSelectConversation,
  onAddNegotiatedToCart,
  onRequireAuth,
  onRefreshMarketplace,
}) => {
  const [messageText, setMessageText] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const [offerPriceInput, setOfferPriceInput] = useState('');
  const [showOfferBox, setShowOfferBox] = useState(Boolean(negotiateProduct));
  const [sending, setSending] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(activeConversationId));
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || conversations[0] || null,
    [conversations, activeConversationId]
  );

  const shopNegotiableProducts = useMemo(() => {
    if (!activeConv) return [];
    return products.filter((p) => p.shopId === activeConv.shopId && p.negotiable);
  }, [products, activeConv]);

  const [selectedOfferProdId, setSelectedOfferProdId] = useState(
    negotiateProduct?.id || shopNegotiableProducts[0]?.id || ''
  );

  useEffect(() => {
    if (activeConversationId) {
      setMobileShowThread(true);
    }
  }, [activeConversationId]);

  useEffect(() => {
    if (negotiateProduct) {
      setShowOfferBox(true);
      setSelectedOfferProdId(negotiateProduct.id);
    }
  }, [negotiateProduct]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.id, activeConv?.messages.length]);

  if (!currentUser || !authToken) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <MessageSquare className="w-10 h-10 mx-auto text-[#0F766E]" />
        <h2 className="text-2xl font-bold">Messagerie & Négociation directe</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Connectez-vous pour discuter avec les commerçants, envoyer des photos et négocier vos prix en temps réel.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold"
        >
          Se connecter
        </button>
      </div>
    );
  }

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const canSend = Boolean(messageText.trim() || imagePreview || (showOfferBox && offerPriceInput));

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !canSend) return;
    setSending(true);
    try {
      const offerPrice = showOfferBox && offerPriceInput ? Number(offerPriceInput) : undefined;
      const targetProdId = selectedOfferProdId || negotiateProduct?.id || shopNegotiableProducts[0]?.id;
      const resp = await apiFetch(`/api/conversations/${activeConv.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          text: messageText,
          imageUrl: imagePreview || undefined,
          offerPrice,
          offerProductId: offerPrice ? targetProdId : undefined,
        }),
      });
      if (resp.ok) {
        setMessageText('');
        setImagePreview('');
        setOfferPriceInput('');
        setShowOfferBox(false);
        onRefreshMarketplace();
      }
    } finally {
      setSending(false);
    }
  };

  const handleOfferDecision = async (msgId: string, status: 'accepted' | 'rejected') => {
    if (!activeConv) return;
    try {
      await apiFetch(`/api/conversations/${activeConv.id}/offers/${msgId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status }),
      });
      onRefreshMarketplace();
    } catch {
      // Ignore network error
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[70vh] md:min-h-[580px]">
        {/* Conversations Sidebar */}
        <aside className={`${mobileShowThread && activeConv ? 'hidden md:flex' : 'flex'} md:col-span-4 border-b md:border-b-0 md:border-r border-stone-200 dark:border-stone-800 flex-col`}>
          <div className="p-4 border-b border-stone-200 dark:border-stone-800">
            <h2 className="text-base font-bold">Conversations ({conversations.length})</h2>
            <p className="text-xs text-stone-500">Discussions clients & négociations</p>
          </div>
          <div className="divide-y divide-stone-100 dark:divide-stone-800 overflow-y-auto flex-1">
            {conversations.length === 0 ? (
              <p className="p-6 text-xs text-stone-500 leading-relaxed">
                Aucune conversation active. Cliquez sur « Discuter » ou sur l’icône de messagerie depuis une boutique ou un produit.
              </p>
            ) : (
              conversations.map((conv) => {
                const isSelected = activeConv?.id === conv.id;
                const peerName = conv.clientId === currentUser.uid ? conv.shopName : conv.clientName;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      setMobileShowThread(true);
                    }}
                    className={`w-full min-h-[60px] text-left p-4 transition-colors ${
                      isSelected
                        ? 'bg-teal-50/70 dark:bg-teal-950/30'
                        : 'hover:bg-stone-50 dark:hover:bg-stone-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">{peerName}</p>
                      <span className="text-[11px] font-mono tabular-nums text-stone-400 shrink-0">
                        {formatTime(conv.updatedAt)}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 truncate mt-0.5">{conv.lastMessage || 'Nouvelle discussion'}</p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Chat Thread */}
        <div className={`${!mobileShowThread && activeConv ? 'hidden md:flex' : 'flex'} md:col-span-8 flex-col justify-between`}>
          {!activeConv ? (
            <div className="flex-1 flex items-center justify-center p-8 text-xs text-stone-500">
              Sélectionnez une discussion pour afficher les messages.
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label="Retour aux conversations"
                    className="md:hidden min-h-[40px] min-w-[40px] -ml-2 rounded-lg flex items-center justify-center text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div>
                    <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                      {activeConv.clientId === currentUser.uid ? activeConv.shopName : activeConv.clientName}
                    </h3>
                    <p className="text-xs text-stone-500">Messagerie directe · Négociation</p>
                  </div>
                </div>
                {shopNegotiableProducts.length > 0 && activeConv.clientId === currentUser.uid && (
                  <button
                    type="button"
                    onClick={() => setShowOfferBox((v) => !v)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      showOfferBox
                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                        : 'border-[#0F766E] text-[#0F766E] dark:text-teal-400'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>Proposer un prix</span>
                  </button>
                )}
              </div>

              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[430px]">
                {activeConv.messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center py-12 text-xs text-stone-500">
                    Démarrez la discussion en envoyant un message ou une offre de prix.
                  </div>
                ) : (
                  activeConv.messages.map((msg) => {
                    const isMine = msg.senderId === currentUser.uid;
                    const linkedProduct = msg.offerProductId
                      ? products.find((p) => p.id === msg.offerProductId)
                      : undefined;
                    return (
                      <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[82%] rounded-2xl p-3.5 space-y-2 text-xs ${
                            isMine
                              ? 'bg-[#0F766E] text-white'
                              : 'bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 opacity-80 text-[11px]">
                            <span className="font-semibold">{msg.senderName}</span>
                            <span className="font-mono tabular-nums">{formatTime(msg.createdAt)}</span>
                          </div>
                          {msg.imageUrl && (
                            <img
                              src={msg.imageUrl}
                              alt="Pièce jointe"
                              className="rounded-lg max-h-48 object-cover"
                            />
                          )}
                          <p className="leading-relaxed">{msg.text}</p>

                          {msg.offerPrice && (
                            <div
                              className={`p-3 rounded-xl border ${
                                isMine
                                  ? 'bg-black/15 border-white/20'
                                  : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700'
                              } space-y-2`}
                            >
                              <p className="font-bold font-mono tabular-nums">
                                Offre : {formatMoney(msg.offerPrice, currency)}
                                {msg.offerProductName ? ` · ${msg.offerProductName}` : ''}
                              </p>
                              <p className="text-[11px] opacity-85">
                                Statut :{' '}
                                {msg.offerStatus === 'accepted'
                                  ? 'Acceptée'
                                  : msg.offerStatus === 'rejected'
                                  ? 'Refusée'
                                  : 'En attente de réponse'}
                              </p>
                              {msg.offerStatus === 'pending' && activeConv.merchantId === currentUser.uid && (
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleOfferDecision(msg.id, 'accepted')}
                                    className="min-h-[36px] px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                                  >
                                    <Check className="w-3.5 h-3.5" /> Accepter
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOfferDecision(msg.id, 'rejected')}
                                    className="min-h-[36px] px-3 py-1 rounded-lg bg-red-600 text-white font-semibold inline-flex items-center gap-1"
                                  >
                                    <X className="w-3.5 h-3.5" /> Refuser
                                  </button>
                                </div>
                              )}
                              {msg.offerStatus === 'accepted' &&
                                activeConv.clientId === currentUser.uid &&
                                linkedProduct && (
                                  <button
                                    type="button"
                                    onClick={() => onAddNegotiatedToCart(linkedProduct, msg.offerPrice!)}
                                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-stone-900 text-white font-semibold"
                                  >
                                    Commander au prix négocié
                                  </button>
                                )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <form onSubmit={handleSendMessage} className="p-4 border-t border-stone-200 dark:border-stone-800 space-y-3">
                {showOfferBox && (
                  <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={selectedOfferProdId || shopNegotiableProducts[0]?.id || ''}
                      onChange={(e) => setSelectedOfferProdId(e.target.value)}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-xs text-stone-900 dark:text-stone-100"
                    >
                      {shopNegotiableProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatMoney(p.price, currency)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      value={offerPriceInput}
                      onChange={(e) => setOfferPriceInput(e.target.value)}
                      placeholder="Votre prix proposé (FCFA)"
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 text-base sm:text-xs font-mono text-stone-900 dark:text-stone-100"
                    />
                  </div>
                )}

                {imagePreview && (
                  <div className="flex items-center gap-3 text-xs">
                    <img src={imagePreview} alt="Aperçu" className="h-12 w-12 rounded-lg object-cover border border-stone-200 dark:border-stone-700" />
                    <button type="button" onClick={() => setImagePreview('')} className="text-red-500 underline">
                      Retirer la photo
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <label
                    aria-label="Joindre une photo"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-stone-200 dark:border-stone-700 cursor-pointer hover:bg-stone-50 dark:hover:bg-stone-800 shrink-0"
                  >
                    <ImagePlus className="w-4 h-4 text-stone-600 dark:text-stone-300" />
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                  <input
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder="Écrivez votre message..."
                    className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs text-stone-900 dark:text-stone-100"
                  />
                  <button
                    type="submit"
                    disabled={sending || !canSend}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Envoyer</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
